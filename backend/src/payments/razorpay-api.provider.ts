import { createHmac, timingSafeEqual } from "node:crypto";
import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  RazorpayOrderEntity,
  RazorpayPaymentEntity,
  RazorpayProvider,
  RazorpayRefundEntity,
} from "./razorpay-provider.interface";

const RAZORPAY_API_BASE_URL = "https://api.razorpay.com/v1";
const REQUEST_TIMEOUT_MS = 10_000;

@Injectable()
export class RazorpayApiProvider implements RazorpayProvider {
  private readonly logger = new Logger(RazorpayApiProvider.name);

  constructor(private readonly configService: ConfigService) {}

  private getKeyId(): string {
    return (this.configService.get<string>("razorpay.keyId") ?? "").trim();
  }

  private getKeySecret(): string {
    return (this.configService.get<string>("razorpay.keySecret") ?? "").trim();
  }

  private getWebhookSecret(): string {
    return (this.configService.get<string>("razorpay.webhookSecret") ?? "").trim();
  }

  isCheckoutConfigured(): boolean {
    return Boolean(this.getKeyId() && this.getKeySecret());
  }

  isWebhookConfigured(): boolean {
    return Boolean(this.getWebhookSecret());
  }

  getPublicKeyId(): string {
    const keyId = this.getKeyId();
    if (!keyId || !this.getKeySecret()) {
      throw new ServiceUnavailableException(
        "Razorpay payment gateway is not configured on the server.",
      );
    }
    return keyId;
  }

  private getAuthHeader(): string {
    const keyId = this.getKeyId();
    const keySecret = this.getKeySecret();
    if (!keyId || !keySecret) {
      throw new ServiceUnavailableException(
        "Razorpay payment gateway is not configured on the server.",
      );
    }
    const token = Buffer.from(`${keyId}:${keySecret}`, "utf8").toString("base64");
    return `Basic ${token}`;
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const authHeader = this.getAuthHeader();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${RAZORPAY_API_BASE_URL}${path}`, {
        method,
        headers: {
          Authorization: authHeader,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });

      const responseText = await response.text();
      let parsed: unknown = null;
      if (responseText) {
        try {
          parsed = JSON.parse(responseText);
        } catch {
          parsed = null;
        }
      }

      if (!response.ok) {
        const providerMessage =
          typeof parsed === "object" &&
          parsed !== null &&
          "error" in parsed &&
          typeof (parsed as { error?: { description?: unknown } }).error?.description === "string"
            ? (parsed as { error: { description: string } }).error.description
            : `Razorpay API returned HTTP ${response.status}`;
        this.logger.warn(`Razorpay API error on ${method} ${path}: status=${response.status}`);
        throw new BadGatewayException(providerMessage);
      }

      return parsed as T;
    } catch (error) {
      if (error instanceof BadGatewayException || error instanceof ServiceUnavailableException) {
        throw error;
      }
      if (error instanceof Error && error.name === "AbortError") {
        this.logger.warn(`Razorpay API request timed out on ${method} ${path}`);
        throw new BadGatewayException("Payment gateway request timed out. Please try again.");
      }
      this.logger.error(`Razorpay API communication failure on ${method} ${path}`);
      throw new BadGatewayException("Unable to communicate with payment gateway.");
    } finally {
      clearTimeout(timeout);
    }
  }

  async createOrder(input: {
    amountPaise: number;
    currency: "INR";
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<RazorpayOrderEntity> {
    return this.request<RazorpayOrderEntity>("POST", "/orders", {
      amount: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt,
      ...(input.notes ? { notes: input.notes } : {}),
    });
  }

  async fetchPayment(paymentId: string): Promise<RazorpayPaymentEntity> {
    return this.request<RazorpayPaymentEntity>("GET", `/payments/${encodeURIComponent(paymentId)}`);
  }

  async capturePayment(
    paymentId: string,
    amountPaise: number,
    currency: "INR",
  ): Promise<RazorpayPaymentEntity> {
    return this.request<RazorpayPaymentEntity>(
      "POST",
      `/payments/${encodeURIComponent(paymentId)}/capture`,
      {
        amount: amountPaise,
        currency,
      },
    );
  }

  async createRefund(
    paymentId: string,
    input: {
      amountPaise: number;
      receipt?: string;
      notes?: Record<string, string>;
    },
  ): Promise<RazorpayRefundEntity> {
    return this.request<RazorpayRefundEntity>(
      "POST",
      `/payments/${encodeURIComponent(paymentId)}/refund`,
      {
        amount: input.amountPaise,
        speed: "normal",
        ...(input.receipt ? { receipt: input.receipt } : {}),
        ...(input.notes ? { notes: input.notes } : {}),
      },
    );
  }

  verifyCheckoutSignature(input: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }): boolean {
    const keySecret = this.getKeySecret();
    if (!keySecret) {
      throw new ServiceUnavailableException(
        "Razorpay payment gateway is not configured on the server.",
      );
    }

    const expectedHex = createHmac("sha256", keySecret)
      .update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`)
      .digest("hex");

    return constantTimeHexEqual(expectedHex, input.razorpaySignature.trim());
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
    const webhookSecret = this.getWebhookSecret();
    if (!webhookSecret) {
      throw new ServiceUnavailableException(
        "Razorpay webhook secret is not configured on the server.",
      );
    }
    if (!rawBody || rawBody.length === 0 || !signature.trim()) {
      return false;
    }

    const expectedHex = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    return constantTimeHexEqual(expectedHex, signature.trim());
  }
}

function constantTimeHexEqual(expectedHex: string, providedHex: string): boolean {
  const normalizedProvided = providedHex.toLowerCase();
  if (!/^[0-9a-f]+$/.test(normalizedProvided)) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const providedBuf = Buffer.from(normalizedProvided, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}
