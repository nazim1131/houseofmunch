import { describe, expect, it, beforeEach, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { cartActions, cartStore } from "@/stores/cart-store";
import { orderActions, ordersStore } from "@/stores/orders-store";
import { storefrontOrdersService } from "@/services/storefront-orders-service";
import { Route as CheckoutRoute } from "@/routes/checkout";
import { Route as OtpRoute } from "@/routes/otp-verification";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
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

describe("checkout and payment state security", () => {
  beforeEach(() => {
    cartActions.clear();
    cartActions.add("double-smash-melt", ["extra-cheddar"], 2);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("cannot mark an order paid via frontend orderActions or without backend verification", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    await expect(
      storefrontOrdersService.createCheckoutOrder(cartStore.get(), {
        address: "418 Oakwood Ave, Apt 4B",
        landmark: "Cedar Park",
        contact: "+91 9876543210",
      }),
    ).rejects.toMatchObject({ code: "API_NOT_CONFIGURED" });

    await expect(
      storefrontOrdersService.verifyRazorpayPayment({
        orderId: "ord_1",
        razorpayOrderId: "order_rzp_1",
        razorpayPaymentId: "pay_1",
        razorpaySignature: "sig_1",
      }),
    ).rejects.toMatchObject({ code: "API_NOT_CONFIGURED" });

    // Rejecting a paid demo order moves it to refund_pending, never paid or refunded locally
    const target = ordersStore.get().find((o) => o.paymentStatus === "paid");
    expect(target).toBeDefined();
    if (target) {
      orderActions.setStatus(target.id, "Rejected");
      const updated = ordersStore.get().find((o) => o.id === target.id);
      expect(updated?.paymentStatus).toBe("refund_pending");
    }
  });

  it("renders Checkout without raw card inputs or debug toggle, preserves cart on error, and re-enables submit", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    const CheckoutComponent = CheckoutRoute.options.component;
    expect(CheckoutComponent).toBeDefined();
    if (!CheckoutComponent) return;

    render(<CheckoutComponent />);

    // Raw card number, expiry, CVV inputs and debug toggle must be absent
    expect(screen.queryByLabelText(/card number/i)).toBeNull();
    expect(screen.queryByLabelText(/expiry/i)).toBeNull();
    expect(screen.queryByLabelText(/cvv/i)).toBeNull();
    expect(screen.queryByText(/toggle payment failed/i)).toBeNull();

    // Fill delivery address & handoff contact
    fireEvent.change(screen.getByLabelText(/full street address/i), {
      target: { value: "418 Oakwood Ave, Apt 4B" },
    });
    fireEvent.change(screen.getByLabelText(/handoff contact/i), {
      target: { value: "+91 9876543210" },
    });

    const submitButton = screen.getByRole("button", {
      name: /proceed to online payment/i,
    });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /online payment via razorpay is unavailable/i,
      );
    });

    // Submit button must NOT remain permanently locked after failed checkout
    expect(submitButton).not.toBeDisabled();
    // Cart must NOT be cleared before confirmed order + verified payment
    expect(cartStore.get().length).toBe(1);
  });

  it("renders OTP verification without prefilled digits or debug verified toggle", () => {
    const OtpComponent = OtpRoute.options.component;
    expect(OtpComponent).toBeDefined();
    if (!OtpComponent) return;

    render(<OtpComponent />);
    expect(screen.queryByText(/toggle verified state/i)).toBeNull();
    for (let i = 1; i <= 6; i++) {
      const input = screen.getByLabelText(`OTP digit ${i}`) as HTMLInputElement;
      expect(input.value).toBe("");
    }
  });
});
