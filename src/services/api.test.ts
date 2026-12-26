import { describe, expect, it, vi, afterEach } from "vitest";
import { ApiError, apiClient, createIdempotencyKey } from "./api";
import { describeError, isClientDisconnectError, redactSensitiveText } from "@/lib/error-capture";

describe("apiClient", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("throws API_NOT_CONFIGURED when VITE_API_BASE_URL is missing", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    await expect(apiClient.get("/menu")).rejects.toMatchObject({
      code: "API_NOT_CONFIGURED",
      status: 0,
      isConfigError: true,
    });
  });

  it("sends credentials: include and Idempotency-Key without retrying POSTs", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const idemKey = createIdempotencyKey();
    const res = await apiClient.post<{ ok: boolean }>(
      "/orders/checkout",
      { items: [] },
      { idempotencyKey: idemKey },
    );

    expect(res).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.houseofmunch.in/orders/checkout");
    expect(init.credentials).toBe("include");
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe(idemKey);
  });

  it("normalizes 401 and 403 API errors consistently", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Session expired" }), {
          status: 401,
        }),
      ),
    );
    await expect(apiClient.get("/auth/me")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
      isUnauthorized: true,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Forbidden role" }), {
          status: 403,
        }),
      ),
    );
    await expect(apiClient.get("/admin/orders")).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
      isForbidden: true,
    });
  });

  it("handles AbortController request timeouts cleanly", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("Aborted", "AbortError")),
            );
          }),
      ),
    );

    await expect(apiClient.get("/slow", { timeoutMs: 10 })).rejects.toBeInstanceOf(ApiError);
  });

  it("redacts secrets and credentials in error descriptions", () => {
    const raw =
      'Bearer eyJhbGciOiJIUzI1NiJ9.abc mongodb+srv://user:pass@cluster.mongodb.net sk_live_12345 "otp":"482910" "password":"secret"';
    const clean = redactSensitiveText(raw);
    expect(clean).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(clean).not.toContain("user:pass");
    expect(clean).not.toContain("sk_live_12345");
    expect(clean).not.toContain("482910");
    expect(clean).not.toContain("secret");
  });

  it("formats benign client socket disconnects without misleading status 500 noise", () => {
    const abortErr = Object.assign(new Error("aborted"), { statusCode: 500 });
    abortErr.stack =
      "Error: aborted\n    at abortIncoming (node:_http_server:942:17)\n    at socketOnClose (node:_http_server:935:17)";
    expect(isClientDisconnectError(abortErr)).toBe(true);
    expect(describeError(abortErr)).toBe(
      "Client disconnected before SSR response completed (request aborted).",
    );
  });
});
