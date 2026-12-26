import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route as RegisterRoute } from "@/routes/register";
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

describe("Customer Create Account page redesign (/register)", () => {
  afterEach(() => {
    cleanup();
    mockNavigate.mockReset();
    vi.restoreAllMocks();
  });

  it("renders shared branding panel with exact burger PNG, form fields, +91 code, Sign In, and legal banner", () => {
    const RegisterComponent = RegisterRoute.options.component!;
    render(<RegisterComponent />);

    expect(screen.getByRole("heading", { name: /join the munch club!/i })).toBeInTheDocument();
    expect(
      screen.getByText(/create your account once, save your delivery addresses/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /create customer account/i })).toBeInTheDocument();

    const burgerImg = screen.getByRole("img", { name: /house of munch burger and fries/i });
    expect(burgerImg).toHaveAttribute("src", "/images/branding/sign-in_burger.png");
    expect(burgerImg.className).toContain("object-contain");

    expect(screen.getByPlaceholderText("Enter your full name")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("name@example.in")).toBeInTheDocument();
    expect(screen.getByLabelText("Country code")).toHaveValue("+91");
    expect(screen.getByPlaceholderText("Enter 10-digit mobile number")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("At least 8 characters")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Re-enter your password")).toBeInTheDocument();

    expect(screen.getByText("OR")).toBeInTheDocument();
    expect(screen.getByText("Already registered?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^sign in$/i })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: /privacy policy/i })).toHaveAttribute(
      "href",
      "/privacy-policy",
    );
    expect(screen.getByRole("link", { name: /terms & conditions/i })).toHaveAttribute(
      "href",
      "/terms",
    );
    expect(screen.getByRole("link", { name: /cancellation & refund policy/i })).toHaveAttribute(
      "href",
      "/refund-policy",
    );
  });

  it("validates fields and supports independent password visibility toggles", () => {
    const RegisterComponent = RegisterRoute.options.component!;
    const registerSpy = vi.spyOn(authService, "registerCustomer");
    render(<RegisterComponent />);

    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    const confirmInput = screen.getByLabelText(/^confirm password$/i) as HTMLInputElement;

    expect(passwordInput.type).toBe("password");
    expect(confirmInput.type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordInput.type).toBe("text");
    expect(confirmInput.type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Show confirm password" }));
    expect(confirmInput.type).toBe("text");

    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "bad-email" } });
    fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: "12345" } });
    fireEvent.change(passwordInput, { target: { value: "short" } });
    fireEvent.change(confirmInput, { target: { value: "different" } });
    fireEvent.click(screen.getByRole("button", { name: /continue & verify email/i }));

    expect(screen.getByText(/enter your full name\./i)).toBeInTheDocument();
    expect(screen.getByText(/enter a valid email address\./i)).toBeInTheDocument();
    expect(screen.getByText(/enter a valid 10-digit indian mobile number\./i)).toBeInTheDocument();
    expect(screen.getByText(/password must be at least 8 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match\./i)).toBeInTheDocument();
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it("submits normalized Indian phone payload, prevents duplicates, handles errors honestly, and navigates to OTP verification", async () => {
    const RegisterComponent = RegisterRoute.options.component!;
    const setPendingSpy = vi.spyOn(storefrontAccountService, "setPendingEmail");

    let rejectFirst!: (err: Error) => void;
    const firstPromise = new Promise<{ message: string; email: string }>((_res, rej) => {
      rejectFirst = rej;
    });

    const registerSpy = vi.spyOn(authService, "registerCustomer").mockReturnValueOnce(firstPromise);

    render(<RegisterComponent />);

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "  Aarav Sharma  " },
    });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "  AARAV@Example.IN " },
    });
    fireEvent.change(screen.getByLabelText(/mobile number/i), {
      target: { value: "98765 43210" },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "SecretPass123" },
    });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), {
      target: { value: "SecretPass123" },
    });

    const submitBtn = screen.getByRole("button", { name: /continue & verify email/i });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(registerSpy).toHaveBeenCalledTimes(1);
    expect(registerSpy).toHaveBeenCalledWith({
      name: "Aarav Sharma",
      email: "aarav@example.in",
      phone: "+919876543210",
      password: "SecretPass123",
      confirmPassword: "SecretPass123",
    });
    expect(screen.getByRole("button", { name: /creating account\.\.\./i })).toBeDisabled();

    rejectFirst(new Error("Email delivery temporarily unavailable. Please try again."));
    expect(
      await screen.findByText(/email delivery temporarily unavailable\. please try again\./i),
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect((screen.getByLabelText(/full name/i) as HTMLInputElement).value).toBe(
      "  Aarav Sharma  ",
    );

    registerSpy.mockClear();
    registerSpy.mockResolvedValueOnce({
      message: "Verification OTP sent to your email address.",
      email: "aarav@example.in",
    });

    fireEvent.click(screen.getByRole("button", { name: /continue & verify email/i }));

    await waitFor(() => {
      expect(setPendingSpy).toHaveBeenCalledWith("aarav@example.in");
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/otp-verification" });
    });
  });
});
