export const RAZORPAY_PROVIDER_TOKEN = Symbol("RAZORPAY_PROVIDER");

export interface RazorpayOrderEntity {
  id: string;
  entity: "order";
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt?: string;
  status: string;
  created_at?: number;
}

export interface RazorpayPaymentEntity {
  id: string;
  entity: "payment";
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed" | string;
  order_id: string;
  method?: string;
  captured?: boolean;
  error_code?: string | null;
  error_description?: string | null;
  created_at?: number;
}

export interface RazorpayRefundEntity {
  id: string;
  entity: "refund";
  amount: number;
  currency: string;
  payment_id: string;
  receipt?: string | null;
  status: "pending" | "processed" | "failed" | string;
  created_at?: number;
}

export interface RazorpayProvider {
  isCheckoutConfigured(): boolean;
  isWebhookConfigured(): boolean;
  getPublicKeyId(): string;
  createOrder(input: {
    amountPaise: number;
    currency: "INR";
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<RazorpayOrderEntity>;
  fetchPayment(paymentId: string): Promise<RazorpayPaymentEntity>;
  capturePayment(
    paymentId: string,
    amountPaise: number,
    currency: "INR",
  ): Promise<RazorpayPaymentEntity>;
  createRefund(
    paymentId: string,
    input: {
      amountPaise: number;
      receipt?: string;
      notes?: Record<string, string>;
    },
  ): Promise<RazorpayRefundEntity>;
  verifyCheckoutSignature(input: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }): boolean;
  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean;
}
