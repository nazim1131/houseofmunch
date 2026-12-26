export interface RazorpaySuccessPayload {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
    reason?: string;
    code?: string;
  };
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: "INR";
  name: string;
  description?: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpaySuccessPayload) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", callback: (response: RazorpayFailureResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let scriptLoadPromise: Promise<void> | null = null;

export async function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === "undefined") {
    throw new Error("Razorpay checkout requires a browser environment.");
  }
  if (typeof window.Razorpay === "function") {
    return;
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_SCRIPT_SRC}"]`,
    );
    if (existing) {
      if (typeof window.Razorpay === "function") {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          scriptLoadPromise = null;
          reject(new Error("Could not load Razorpay Checkout script. Please check your network."));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error("Could not load Razorpay Checkout script. Please check your network."));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

export async function openRazorpayCheckout(params: {
  keyId: string;
  amountPaise: number;
  currency: "INR";
  razorpayOrderId: string;
  orderNumber: string;
  customer?: { name?: string; email?: string; phone?: string };
}): Promise<RazorpaySuccessPayload> {
  await loadRazorpayCheckoutScript();
  const RazorpayConstructor = window.Razorpay;
  if (typeof RazorpayConstructor !== "function") {
    throw new Error("Razorpay Checkout SDK is unavailable in this browser.");
  }

  return new Promise<RazorpaySuccessPayload>((resolve, reject) => {
    let settled = false;
    const finishReject = (message: string) => {
      if (settled) return;
      settled = true;
      reject(new Error(message));
    };

    const prefill: { name?: string; email?: string; contact?: string } = {};
    if (params.customer?.name) prefill.name = params.customer.name;
    if (params.customer?.email) prefill.email = params.customer.email;
    if (params.customer?.phone) prefill.contact = params.customer.phone;

    const instance = new RazorpayConstructor({
      key: params.keyId,
      amount: params.amountPaise,
      currency: params.currency,
      name: "House of Munch",
      description: `Order #${params.orderNumber}`,
      order_id: params.razorpayOrderId,
      prefill,
      theme: {
        color: "#b61d14",
      },
      handler: (response) => {
        if (settled) return;
        settled = true;
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          finishReject(
            "Payment window was closed before completing payment. Your bag items have not been cleared.",
          );
        },
      },
    });

    instance.on("payment.failed", (failure) => {
      const description =
        failure?.error?.description ||
        failure?.error?.reason ||
        "Payment failed inside Razorpay Checkout. Please retry.";
      finishReject(description);
    });

    instance.open();
  });
}
