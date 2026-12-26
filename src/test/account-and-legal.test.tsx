import { describe, expect, it, afterEach, vi } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Route as AccountRoute } from "@/routes/account";
import { Route as LoginRoute } from "@/routes/login";
import { Route as OtpRoute } from "@/routes/otp-verification";
import { Route as RegisterRoute } from "@/routes/register";
import { PolicyPage } from "@/components/storefront/PolicyPage";
import { authService } from "@/services/auth-service";
import { storefrontAccountService } from "@/services/storefront-account-service";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    Link: ({
      children,
      to,
      ...rest
    }: {
      children: React.ReactNode;
      to: string;
      [key: string]: unknown;
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

describe("account deletion and legal pages", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    authService.clearLocalSession();
  });

  it("requires explicit DELETE confirmation and refuses deletion honestly when backend is unavailable", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    const AccountComponent = AccountRoute.options.component;
    expect(AccountComponent).toBeDefined();
    if (!AccountComponent) return;

    render(<AccountComponent />);

    const requestBtn = screen.getByRole("button", { name: /request account deletion/i });
    expect(requestBtn).toHaveClass("border-error", "text-error");
    fireEvent.click(requestBtn);
    const confirmInput = await screen.findByPlaceholderText("DELETE");
    const submitDeleteBtn = screen.getByRole("button", { name: /submit deletion request/i });
    expect(submitDeleteBtn).toHaveClass("bg-error", "text-on-error");
    expect(submitDeleteBtn).not.toHaveClass("bg-light-error", "text-light-on-error");

    fireEvent.change(confirmInput, { target: { value: "wrong" } });
    fireEvent.click(submitDeleteBtn);

    const invalidAlert = await screen.findByRole("alert");
    expect(invalidAlert).toHaveTextContent(/type "delete"/i);
    expect(invalidAlert).toHaveClass("text-error");

    fireEvent.change(confirmInput, { target: { value: "DELETE" } });
    fireEvent.click(submitDeleteBtn);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/has NOT been deleted/i);
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("renders legal pages with cross-navigation and explicit business configuration placeholders", () => {
    const { rerender } = render(<PolicyPage policyKey="privacy" />);
    expect(screen.getByRole("heading", { name: /privacy policy/i })).toBeInTheDocument();
    expect(screen.getAllByText(/\[LEGAL_ENTITY_NAME\]/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/\[FSSAI_LICENSE_NUMBER\]/i).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /terms & conditions/i })[0]).toHaveAttribute(
      "href",
      "/terms",
    );
    expect(
      screen.getAllByRole("link", { name: /cancellation & refund policy/i })[0],
    ).toHaveAttribute("href", "/refund-policy");

    rerender(<PolicyPage policyKey="terms" />);
    expect(screen.getByRole("heading", { name: /terms & conditions/i })).toBeInTheDocument();
    expect(screen.getAllByText(/\[GSTIN_NUMBER\]/i).length).toBeGreaterThan(0);

    rerender(<PolicyPage policyKey="refund" />);
    expect(
      screen.getByRole("heading", { name: /cancellation & refund policy/i }),
    ).toBeInTheDocument();
  });

  it("exposes signup and legal navigation on login and register without US placeholders", () => {
    const LoginComponent = LoginRoute.options.component;
    const RegisterComponent = RegisterRoute.options.component;
    expect(LoginComponent).toBeDefined();
    expect(RegisterComponent).toBeDefined();
    if (!LoginComponent || !RegisterComponent) return;

    const { unmount } = render(<LoginComponent />);
    expect(screen.getByRole("link", { name: /create account/i })).toHaveAttribute(
      "href",
      "/register",
    );
    expect(screen.getByRole("link", { name: /privacy policy/i })).toHaveAttribute(
      "href",
      "/privacy-policy",
    );
    expect(screen.queryByPlaceholderText(/\+1 \(555\)/i)).toBeNull();
    unmount();

    render(<RegisterComponent />);
    expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: /terms & conditions/i })).toHaveAttribute(
      "href",
      "/terms",
    );
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^confirm password$/i)).toBeInTheDocument();
    expect(screen.queryByText(/send otp.*sms/i)).toBeNull();
    expect(storefrontAccountService.getContact().phone).not.toContain("+1 (555)");
  });

  it("renders email+password login with forgot-password switch and email OTP verification copy", () => {
    const LoginComponent = LoginRoute.options.component;
    const OtpComponent = OtpRoute.options.component;
    expect(LoginComponent).toBeDefined();
    expect(OtpComponent).toBeDefined();
    if (!LoginComponent || !OtpComponent) return;

    const { unmount } = render(<LoginComponent />);
    expect(screen.getByRole("heading", { name: /sign in with email/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /forgot password\?/i }));
    expect(screen.getByRole("heading", { name: /reset password/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /send reset code/i })).toBeInTheDocument();
    unmount();

    render(<OtpComponent />);
    expect(screen.getByRole("heading", { name: /enter 6-digit email otp/i })).toBeInTheDocument();
    expect(screen.queryByText(/mobile number/i)).toBeNull();
  });

  it("supports forgot-password OTP request, visible resend cooldown countdown, and safe OTP resend", async () => {
    vi.useFakeTimers();
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    let forgotCalls = 0;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/auth/customer/password/forgot")) {
        forgotCalls += 1;
        return new Response(
          JSON.stringify({
            message:
              "If a verified customer account exists with this email address, a password reset code has been sent.",
            cooldownSeconds: 2,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    });

    try {
      const LoginComponent = LoginRoute.options.component;
      expect(LoginComponent).toBeDefined();
      if (!LoginComponent) return;

      render(<LoginComponent />);
      fireEvent.click(screen.getByRole("button", { name: /forgot password\?/i }));

      const emailInput = screen.getByLabelText(/email address/i);
      fireEvent.change(emailInput, { target: { value: "customer@example.in" } });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /send reset code/i }));
      });

      expect(forgotCalls).toBe(1);
      expect(screen.getByRole("heading", { name: /enter reset code/i })).toBeInTheDocument();
      expect((screen.getByLabelText(/email address/i) as HTMLInputElement).value).toBe(
        "customer@example.in",
      );

      const cooldownButton = screen.getByRole("button", { name: /resend otp \(00:02\)/i });
      expect(cooldownButton).toBeDisabled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      const activeResendButton = screen.getByRole("button", { name: /^resend otp$/i });
      expect(activeResendButton).not.toBeDisabled();

      await act(async () => {
        fireEvent.click(activeResendButton);
      });

      expect(forgotCalls).toBe(2);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: /resend otp \(00:02\)/i })).toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders authenticated customer data from GET /auth/me without demo fallback and persists edits via PATCH /auth/me", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    let currentName = "Nazim";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? "GET";
      if (url.endsWith("/auth/me") && method === "PATCH") {
        currentName = "Nazim Husain";
        return new Response(
          JSON.stringify({
            id: "cust-nazim",
            name: currentName,
            email: "husainmohammadnazim@gmail.com",
            phone: "+918447240204",
            emailVerified: true,
            phoneVerified: false,
            role: "customer",
            roleLabel: "Customer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "cust-nazim",
            name: currentName,
            email: "husainmohammadnazim@gmail.com",
            phone: "+918447240204",
            emailVerified: true,
            phoneVerified: false,
            role: "customer",
            roleLabel: "Customer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/auth/me/addresses")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/auth/me/notification-preferences")) {
        return new Response(
          JSON.stringify({
            smsOptIn: false,
            whatsappOptIn: false,
            smsProviderConfigured: false,
            whatsappProviderConfigured: false,
            emailNotificationsActive: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const AccountComponent = AccountRoute.options.component;
    expect(AccountComponent).toBeDefined();
    if (!AccountComponent) return;

    render(<AccountComponent />);

    expect(await screen.findByRole("heading", { name: "Nazim" })).toBeInTheDocument();
    expect(screen.getByLabelText("Full Name")).toHaveValue("Nazim");
    expect(screen.getByLabelText("Mobile Number")).toHaveValue("+918447240204");
    expect(screen.getByLabelText("Email")).toHaveValue("husainmohammadnazim@gmail.com");
    expect(screen.getAllByText(/email verified/i).length).toBeGreaterThan(0);

    // Must never display hardcoded demo customer or phone OTP badge
    expect(screen.queryByText(/Aarav Sharma/i)).toBeNull();
    expect(screen.queryByText(/customer\.demo@example\.in/i)).toBeNull();
    expect(screen.queryByText(/\+91 98000 00001/i)).toBeNull();
    expect(screen.queryByText(/OTP Verified/i)).toBeNull();

    fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Nazim Husain" } });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Nazim Husain" })).toBeInTheDocument();
    });
    const patchCalls = fetchMock.mock.calls.filter(
      ([input, init]) =>
        String(input).endsWith("/auth/me") && (init as RequestInit | undefined)?.method === "PATCH",
    );
    expect(patchCalls).toHaveLength(1);
  });
});
