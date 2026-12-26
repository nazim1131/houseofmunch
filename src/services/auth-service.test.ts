import { describe, expect, it, beforeEach, vi, afterEach } from "vitest";
import { isRedirect } from "@tanstack/react-router";
import { authService } from "./auth-service";
import { ensureAreaSession } from "@/lib/route-guards";
import { loginData } from "@/mocks/admin-login";
import { otpDemoConfig } from "@/mocks/storefront-account";

describe("authentication security", () => {
  beforeEach(() => {
    authService.clearLocalSession();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("does not prefill admin credentials or OTP digits", () => {
    expect(loginData.email).toBe("");
    expect(loginData.password).toBe("");
    expect(otpDemoConfig.email).toBe("");
    expect(otpDemoConfig.initialDigits).toEqual(["", "", "", "", "", ""]);
  });

  it("rejects customer email OTP, login, register, and reset without backend configuration", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    await expect(
      authService.registerCustomer({
        name: "Aarav",
        email: "aarav@example.in",
        phone: "+919876543210",
        password: "StrongPassword123!",
        confirmPassword: "StrongPassword123!",
      }),
    ).rejects.toMatchObject({ code: "API_NOT_CONFIGURED" });
    await expect(
      authService.verifyCustomerEmailOtp("aarav@example.in", "123456"),
    ).rejects.toMatchObject({ code: "API_NOT_CONFIGURED" });
    await expect(
      authService.loginCustomer("aarav@example.in", "StrongPassword123!"),
    ).rejects.toMatchObject({ code: "API_NOT_CONFIGURED" });
    await expect(authService.requestPasswordReset("aarav@example.in")).rejects.toMatchObject({
      code: "API_NOT_CONFIGURED",
    });
    expect(authService.getSession("customer")).toBeNull();
  });

  it("posts customer email+password login and sets authenticated session cleanly", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: "c1",
          name: "Aarav Sharma",
          role: "customer",
          roleLabel: "Customer",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const session = await authService.loginCustomer("aarav@example.in", "StrongPassword123!");
    expect(session).toMatchObject({ id: "c1", role: "customer" });
    expect(authService.getSession("customer")).toEqual(session);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.houseofmunch.in/api/v1/auth/customer/login",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("rejects admin and manager login without backend configuration", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    await expect(
      authService.loginAdmin("admin@houseofmunch.in", "StrongPass123"),
    ).rejects.toMatchObject({ code: "API_NOT_CONFIGURED" });
    await expect(
      authService.loginManager("mgr@houseofmunch.in", "StrongPass123"),
    ).rejects.toMatchObject({ code: "API_NOT_CONFIGURED" });
    expect(authService.getSession("admin")).toBeNull();
    expect(authService.getSession("manager")).toBeNull();
  });

  it("logout clears local session state cleanly", async () => {
    await authService.logout();
    expect(authService.getAuthState()).toEqual({
      status: "unauthenticated",
      session: null,
    });
  });

  it("rotates session via /auth/refresh when /auth/me returns 401", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Expired" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id: "u1", name: "Aarav", role: "customer", roleLabel: "Customer" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const session = await authService.refreshSession();
    expect(session).toMatchObject({ id: "u1", role: "customer" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("https://api.houseofmunch.in/api/v1/auth/refresh");
  });

  it("persists profile updates via PATCH /auth/me and hydrates session on ensureAreaSession", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "c9",
            name: "Nazim",
            email: "nazim@example.in",
            phone: "+918447240204",
            emailVerified: true,
            phoneVerified: false,
            role: "customer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "c9",
            name: "Nazim Updated",
            email: "nazim@example.in",
            phone: "+918447240204",
            emailVerified: true,
            phoneVerified: false,
            role: "customer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    await expect(ensureAreaSession("customer", "/account")).resolves.toBeUndefined();
    expect(authService.getSession("customer")).toMatchObject({
      name: "Nazim",
      email: "nazim@example.in",
      phone: "+918447240204",
      emailVerified: true,
      phoneVerified: false,
    });

    const updated = await authService.updateProfile({ name: "Nazim Updated" });
    expect(updated.name).toBe("Nazim Updated");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("https://api.houseofmunch.in/api/v1/auth/me");
    expect((fetchMock.mock.calls[1]?.[1] as RequestInit).method).toBe("PATCH");
  });

  it("redirects unauthenticated refresh when backend /auth/me fails", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 }),
      );

    let caught: unknown;
    try {
      await ensureAreaSession("customer", "/account");
    } catch (err) {
      caught = err;
    }
    expect(isRedirect(caught)).toBe(true);
  });
});
