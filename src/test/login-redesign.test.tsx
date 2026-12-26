import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { authService } from "@/services/auth-service";
import { storefrontAccountService } from "@/services/storefront-account-service";
import { Route as LoginRoute } from "@/routes/login";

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

describe("Customer Sign In page redesign", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    mockNavigate.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renders reference branding panel with exact burger PNG, form controls, OR divider, Create Account, and legal links", () => {
    const LoginPage = LoginRoute.options.component!;
    render(<LoginPage />);

    // Logo & branding copy
    expect(screen.getByRole("img", { name: "House Of Munch" })).toHaveAttribute(
      "src",
      "/images/HomLogo.png",
    );
    expect(screen.getByText("House of Munch")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Welcome Back!");
    expect(
      screen.getByText(
        /Sign in with your verified email address and password to order fresh dishes and track your kitchen prep live\./i,
      ),
    ).toBeInTheDocument();

    // Provided burger + fries PNG asset (un-cropped, object-contain)
    const burgerImg = screen.getByRole("img", { name: "House of Munch Burger and Fries" });
    expect(burgerImg).toHaveAttribute("src", "/images/branding/sign-in_burger.png");
    expect(burgerImg).toHaveClass("object-contain");

    // Right form card & links
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Sign In with Email");
    expect(
      screen.getByText("Email verification is required once during account registration."),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("name@example.in")).toBeInTheDocument();
    expect(screen.getByText("OR")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Create Account/i })).toHaveAttribute(
      "href",
      "/register",
    );

    // Legal links footer inside card
    expect(screen.getByRole("link", { name: /Privacy Policy/i })).toHaveAttribute(
      "href",
      "/privacy-policy",
    );
    expect(screen.getByRole("link", { name: /Terms & Conditions/i })).toHaveAttribute(
      "href",
      "/terms",
    );
    expect(screen.getByRole("link", { name: /Cancellation & Refund Policy/i })).toHaveAttribute(
      "href",
      "/refund-policy",
    );
  });

  it("validates fields, toggles password visibility, handles unverified/invalid errors, prevents duplicate submits, and navigates after login", async () => {
    const LoginPage = LoginRoute.options.component!;
    render(<LoginPage />);

    const emailInput = screen.getByPlaceholderText("name@example.in") as HTMLInputElement;
    const passwordInput = screen.getByLabelText("Password", {
      selector: "input",
    }) as HTMLInputElement;
    const signInBtn = screen.getByRole("button", { name: /Sign In/i });

    // Invalid email & empty password validation
    fireEvent.change(emailInput, { target: { value: "invalid-email" } });
    fireEvent.click(signInBtn);
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();

    // Password visibility toggle
    expect(passwordInput.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordInput.type).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(passwordInput.type).toBe("password");

    // Unverified email error displays OTP verification link button
    vi.spyOn(authService, "loginCustomer").mockRejectedValueOnce(
      new Error("Please verify your email address before signing in."),
    );
    fireEvent.change(emailInput, { target: { value: "User@Example.IN " } });
    fireEvent.change(passwordInput, { target: { value: "Secret@123" } });
    await act(async () => {
      fireEvent.click(signInBtn);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(
      screen.getByText("Please verify your email address before signing in."),
    ).toBeInTheDocument();
    const pendingSpy = vi.spyOn(storefrontAccountService, "setPendingEmail");
    fireEvent.click(screen.getByRole("button", { name: /Verify user@example\.in via Email OTP/i }));
    expect(pendingSpy).toHaveBeenCalledWith("user@example.in");
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/otp-verification" });

    // Successful sign-in disables duplicate clicks & navigates to /account
    let resolveLogin!: () => void;
    const loginSpy = vi.spyOn(authService, "loginCustomer");
    loginSpy.mockClear();
    loginSpy.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = () =>
            resolve({
              id: "c1",
              name: "Customer",
              email: "user@example.in",
              phone: "",
              emailVerified: true,
              phoneVerified: false,
              role: "customer",
              roleLabel: "Customer",
            });
        }),
    );

    fireEvent.click(signInBtn);
    expect(screen.getByRole("button", { name: /Signing In\.\.\./i })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Signing In\.\.\./i }));
    expect(loginSpy).toHaveBeenCalledTimes(1);
    expect(loginSpy).toHaveBeenCalledWith("user@example.in", "Secret@123");

    await act(async () => {
      resolveLogin();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/account" });
  });

  it("supports Forgot Password -> Reset Code flow and Back to Sign In", async () => {
    const reqResetSpy = vi
      .spyOn(authService, "requestPasswordReset")
      .mockResolvedValue({ message: "Reset code sent.", cooldownSeconds: 60 });

    const LoginPage = LoginRoute.options.component!;
    render(<LoginPage />);

    fireEvent.click(screen.getByRole("button", { name: "Forgot Password?" }));
    expect(screen.getByRole("heading", { name: "Reset Password" })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("name@example.in"), {
      target: { value: "customer@example.in" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Send Reset Code/i }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(reqResetSpy).toHaveBeenCalledWith("customer@example.in");
    expect(screen.getByRole("heading", { name: "Enter Reset Code" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Back to Sign In/i }));
    expect(screen.getByRole("heading", { name: "Sign In with Email" })).toBeInTheDocument();
  });
});
