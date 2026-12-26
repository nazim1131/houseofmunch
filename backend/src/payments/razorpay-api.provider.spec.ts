import { createHmac } from "node:crypto";
import { BadGatewayException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { RazorpayApiProvider } from "./razorpay-api.provider";

function createConfig(values: Record<string, string>): ConfigService {
  return {
    get: <T = string>(key: string): T | undefined => values[key] as T | undefined,
  } as unknown as ConfigService;
}

describe("RazorpayApiProvider", () => {
  const keyId = "rzp_test_hom_123";
  const keySecret = "rzp_test_secret_abc";
  const webhookSecret = "whsec_test_xyz";

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("reports configured state and rejects when credentials are missing", async () => {
    const unconfigured = new RazorpayApiProvider(createConfig({}));
    expect(unconfigured.isCheckoutConfigured()).toBe(false);
    expect(unconfigured.isWebhookConfigured()).toBe(false);
    expect(() => unconfigured.getPublicKeyId()).toThrow(ServiceUnavailableException);
    expect(() =>
      unconfigured.verifyCheckoutSignature({
        razorpayOrderId: "order_1",
        razorpayPaymentId: "pay_1",
        razorpaySignature: "sig",
      }),
    ).toThrow(ServiceUnavailableException);
    expect(() => unconfigured.verifyWebhookSignature(Buffer.from("{}"), "sig")).toThrow(
      ServiceUnavailableException,
    );
    await expect(
      unconfigured.createOrder({ amountPaise: 50000, currency: "INR", receipt: "HOM-1" }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it("verifies checkout HMAC-SHA256 signatures in constant time and rejects invalid/malformed values", () => {
    const provider = new RazorpayApiProvider(
      createConfig({
        "razorpay.keyId": keyId,
        "razorpay.keySecret": keySecret,
        "razorpay.webhookSecret": webhookSecret,
      }),
    );

    const validSignature = createHmac("sha256", keySecret)
      .update("order_hom_1|pay_hom_1")
      .digest("hex");

    expect(
      provider.verifyCheckoutSignature({
        razorpayOrderId: "order_hom_1",
        razorpayPaymentId: "pay_hom_1",
        razorpaySignature: validSignature,
      }),
    ).toBe(true);

    // Tampered character
    const tampered = `${validSignature.slice(0, -1)}${validSignature.endsWith("0") ? "1" : "0"}`;
    expect(
      provider.verifyCheckoutSignature({
        razorpayOrderId: "order_hom_1",
        razorpayPaymentId: "pay_hom_1",
        razorpaySignature: tampered,
      }),
    ).toBe(false);

    // Length / non-hex mismatch
    expect(
      provider.verifyCheckoutSignature({
        razorpayOrderId: "order_hom_1",
        razorpayPaymentId: "pay_hom_1",
        razorpaySignature: "not-a-hex-signature",
      }),
    ).toBe(false);
  });

  it("verifies raw-body webhook HMAC-SHA256 signatures accurately", () => {
    const provider = new RazorpayApiProvider(
      createConfig({
        "razorpay.keyId": keyId,
        "razorpay.keySecret": keySecret,
        "razorpay.webhookSecret": webhookSecret,
      }),
    );

    const rawBody = Buffer.from(
      '{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1"}}}}',
    );
    const validSig = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");

    expect(provider.verifyWebhookSignature(rawBody, validSig)).toBe(true);
    expect(
      provider.verifyWebhookSignature(
        Buffer.from('{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_2"}}}}'),
        validSig,
      ),
    ).toBe(false);
    expect(provider.verifyWebhookSignature(Buffer.alloc(0), validSig)).toBe(false);
    expect(provider.verifyWebhookSignature(rawBody, "")).toBe(false);
  });

  it("calls Razorpay REST v1 with Basic auth and handles error responses safely", async () => {
    const provider = new RazorpayApiProvider(
      createConfig({
        "razorpay.keyId": keyId,
        "razorpay.keySecret": keySecret,
      }),
    );

    const fetchSpy = jest.spyOn(global, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          id: "order_rzp_100",
          entity: "order",
          amount: 52500,
          amount_paid: 0,
          amount_due: 52500,
          currency: "INR",
          receipt: "HOM-100",
          status: "created",
        }),
    } as Response);

    const created = await provider.createOrder({
      amountPaise: 52500,
      currency: "INR",
      receipt: "HOM-100",
    });

    expect(created.id).toBe("order_rzp_100");
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://api.razorpay.com/v1/orders",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
          "Content-Type": "application/json",
        }),
      }),
    );

    jest.spyOn(global, "fetch").mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: { description: "Invalid payment id" } }),
    } as Response);

    await expect(provider.fetchPayment("pay_bad")).rejects.toThrow(BadGatewayException);
  });
});
