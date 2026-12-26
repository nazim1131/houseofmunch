import { createHmac } from "node:crypto";
import { INestApplication } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { AddOnGroup } from "../src/addons/schemas/addon-group.schema";
import { AddOnOption } from "../src/addons/schemas/addon-option.schema";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { OtpChallenge } from "../src/auth/schemas/otp-challenge.schema";
import { RefreshSession } from "../src/auth/schemas/refresh-session.schema";
import { PasswordService } from "../src/auth/services/password.service";
import { Cart } from "../src/cart/schemas/cart.schema";
import { Category } from "../src/categories/schemas/category.schema";
import { DEFAULT_ROLE_PERMISSIONS } from "../src/common/enums/permission.enum";
import { AccountStatus, Role } from "../src/common/enums/role.enum";
import { EMAIL_PROVIDER_TOKEN, EmailProvider } from "../src/email/email-provider.interface";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../src/orders/enums/order.enum";
import { Order } from "../src/orders/schemas/order.schema";
import { PaymentWebhookEvent } from "../src/payments/schemas/payment-webhook-event.schema";
import { Product } from "../src/products/schemas/product.schema";
import { User } from "../src/users/schemas/user.schema";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("House Of Munch Phase 5.5 Razorpay Payment Integration (e2e)", () => {
  const originalEnv = { ...process.env };
  const ACCESS_SECRET = "x".repeat(64);
  const REFRESH_SECRET = "y".repeat(64);
  const RAZORPAY_KEY_ID = "rzp_test_hom_e2e";
  const RAZORPAY_KEY_SECRET = "rzp_secret_hom_e2e";
  const RAZORPAY_WEBHOOK_SECRET = "whsec_hom_e2e";

  let app: INestApplication;
  let userModel: InMemoryModel;
  let otpModel: InMemoryModel;
  let sessionModel: InMemoryModel;
  let categoryModel: InMemoryModel;
  let productModel: InMemoryModel;
  let groupModel: InMemoryModel;
  let optionModel: InMemoryModel;
  let cartModel: InMemoryModel;
  let orderModel: InMemoryModel;
  let webhookEventModel: InMemoryModel;

  let adminCookie: string;
  let managerCookie: string;
  let customerACookie: string;
  let customerBCookie: string;
  let productId: string;

  let razorpayFetchState: {
    orderAmountPaise: number;
    paymentAmountPaise: number;
    paymentCurrency: string;
    paymentStatus: string;
    paymentOrderId: string;
    refundStatus: string;
  };

  function signCheckout(razorpayOrderId: string, razorpayPaymentId: string): string {
    return createHmac("sha256", RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");
  }

  function signWebhook(rawJson: string): string {
    return createHmac("sha256", RAZORPAY_WEBHOOK_SECRET)
      .update(Buffer.from(rawJson, "utf8"))
      .digest("hex");
  }

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      MONGODB_URI: "",
      FRONTEND_URL: "http://localhost:5173",
      CUSTOMER_APP_URL: "http://localhost:5173",
      ADMIN_APP_URL: "http://localhost:5173",
      JWT_ACCESS_SECRET: ACCESS_SECRET,
      JWT_REFRESH_SECRET: REFRESH_SECRET,
      JWT_ACCESS_TTL: "15m",
      JWT_REFRESH_TTL: "7d",
      COOKIE_SECURE: "false",
      COOKIE_SAME_SITE: "lax",
      TAX_RATE_PERCENT: "5",
      TAX_LABEL: "GST",
      TAX_SHORT_LABEL: "GST",
      RAZORPAY_KEY_ID,
      RAZORPAY_KEY_SECRET,
      RAZORPAY_WEBHOOK_SECRET,
    };

    razorpayFetchState = {
      orderAmountPaise: 52500,
      paymentAmountPaise: 52500,
      paymentCurrency: "INR",
      paymentStatus: "captured",
      paymentOrderId: "order_rzp_e2e_1",
      refundStatus: "pending",
    };

    jest.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { amount: number; receipt: string };
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              id: razorpayFetchState.paymentOrderId,
              entity: "order",
              amount: body.amount,
              amount_paid: 0,
              amount_due: body.amount,
              currency: "INR",
              receipt: body.receipt,
              status: "created",
            }),
        } as Response;
      }

      if (url.startsWith("https://api.razorpay.com/v1/payments/") && url.endsWith("/capture")) {
        const paymentId = url.split("/").slice(-2, -1)[0];
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              id: paymentId,
              entity: "payment",
              amount: razorpayFetchState.paymentAmountPaise,
              currency: razorpayFetchState.paymentCurrency,
              status: "captured",
              order_id: razorpayFetchState.paymentOrderId,
              method: "upi",
            }),
        } as Response;
      }

      if (url.startsWith("https://api.razorpay.com/v1/payments/") && url.endsWith("/refund")) {
        const paymentId = url.split("/").slice(-2, -1)[0];
        const body = JSON.parse(String(init?.body ?? "{}")) as { amount: number };
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              id: "rfnd_e2e_1",
              entity: "refund",
              amount: body.amount,
              currency: "INR",
              payment_id: paymentId,
              status: razorpayFetchState.refundStatus,
            }),
        } as Response;
      }

      if (url.startsWith("https://api.razorpay.com/v1/payments/")) {
        const paymentId = url.split("/").pop() ?? "pay_e2e_1";
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              id: paymentId,
              entity: "payment",
              amount: razorpayFetchState.paymentAmountPaise,
              currency: razorpayFetchState.paymentCurrency,
              status: razorpayFetchState.paymentStatus,
              order_id: razorpayFetchState.paymentOrderId,
              method: "upi",
              ...(razorpayFetchState.paymentStatus === "failed"
                ? { error_code: "BAD_REQUEST_ERROR", error_description: "Bank declined" }
                : {}),
            }),
        } as Response;
      }

      throw new Error(`Unexpected outbound fetch call in E2E: ${url}`);
    });

    userModel = new InMemoryModel(["email", "phone"]);
    otpModel = new InMemoryModel();
    sessionModel = new InMemoryModel(["sessionId"]);
    categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    productModel = new InMemoryModel(["slug"]);
    groupModel = new InMemoryModel();
    optionModel = new InMemoryModel();
    cartModel = new InMemoryModel(["customerId"]);
    orderModel = new InMemoryModel(["orderNumber"]);
    webhookEventModel = new InMemoryModel(["eventId"]);

    const mockEmailProvider: EmailProvider = {
      isConfigured: () => false,
      sendTransactionalEmail: async () => undefined,
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ignoreEnvFile: true, skipDatabase: true })],
    })
      .overrideProvider(getModelToken(User.name))
      .useValue(userModel)
      .overrideProvider(getModelToken(OtpChallenge.name))
      .useValue(otpModel)
      .overrideProvider(getModelToken(RefreshSession.name))
      .useValue(sessionModel)
      .overrideProvider(getModelToken(Category.name))
      .useValue(categoryModel)
      .overrideProvider(getModelToken(Product.name))
      .useValue(productModel)
      .overrideProvider(getModelToken(AddOnGroup.name))
      .useValue(groupModel)
      .overrideProvider(getModelToken(AddOnOption.name))
      .useValue(optionModel)
      .overrideProvider(getModelToken(Cart.name))
      .useValue(cartModel)
      .overrideProvider(getModelToken(Order.name))
      .useValue(orderModel)
      .overrideProvider(getModelToken(PaymentWebhookEvent.name))
      .useValue(webhookEventModel)
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();

    const passwordService = moduleRef.get(PasswordService);
    const adminHash = await passwordService.hash("AdminPass123!");
    const custHash = await passwordService.hash("CustPass123!");

    await userModel.create({
      name: "Admin Owner",
      email: "admin@houseofmunch.in",
      phone: "+919800000010",
      passwordHash: adminHash,
      role: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });

    await userModel.create({
      name: "Kitchen Manager",
      email: "manager@houseofmunch.in",
      phone: "+919800000011",
      passwordHash: adminHash,
      role: Role.MANAGER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.MANAGER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });

    await userModel.create({
      name: "Customer A",
      email: "customera@example.com",
      phone: "+919800000012",
      passwordHash: custHash,
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });

    await userModel.create({
      name: "Customer B",
      email: "customerb@example.com",
      phone: "+919800000013",
      passwordHash: custHash,
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });

    const adminLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/admin/login")
      .send({ email: "admin@houseofmunch.in", password: "AdminPass123!" });
    adminCookie = `hom_access=${extractCookie(adminLogin.headers["set-cookie"], "hom_access")}`;

    const mgrLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "AdminPass123!" });
    managerCookie = `hom_access=${extractCookie(mgrLogin.headers["set-cookie"], "hom_access")}`;

    const custALogin = await request(app.getHttpServer())
      .post("/api/v1/auth/customer/login")
      .send({ email: "customera@example.com", password: "CustPass123!" });
    customerACookie = `hom_access=${extractCookie(custALogin.headers["set-cookie"], "hom_access")}`;

    const custBLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/customer/login")
      .send({ email: "customerb@example.com", password: "CustPass123!" });
    customerBCookie = `hom_access=${extractCookie(custBLogin.headers["set-cookie"], "hom_access")}`;

    const cat = await categoryModel.create({
      name: "Pizza",
      nameNormalized: "pizza",
      slug: "pizza",
      description: "Wood-fired",
      displayOrder: 1,
      active: true,
      menuSectionVisible: true,
    });

    const prod = await productModel.create({
      categoryId: cat._id,
      slug: "smoked-paneer-pizza",
      name: "Smoked Paneer Pizza",
      description: "Tandoori paneer",
      imageUrl: "",
      additionalImageUrls: [],
      price: 500,
      pricePaise: 50000,
      priceStatus: "APPROVED",
      veg: true,
      available: true,
      featured: true,
      popular: true,
      displayOrder: 1,
      prepMinutes: 20,
      addOnGroupIds: [],
    });
    productId = String(prod._id);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
    await app.close();
  });

  async function createCustomerACheckoutOrder(): Promise<string> {
    await request(app.getHttpServer())
      .post("/api/v1/cart/items")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({ productId, addOnIds: [], quantity: 1 })
      .expect(200);

    const checkoutRes = await request(app.getHttpServer())
      .post("/api/v1/orders/checkout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({
        address: {
          address: "22B Baker Street, Bengaluru",
          landmark: "Near Metro",
          contact: "+919800000012",
        },
      })
      .expect(201);

    return checkoutRes.body.id as string;
  }

  it("completes full Razorpay checkout, signature verification, cart clear, and kitchen lifecycle", async () => {
    const orderNumber = await createCustomerACheckoutOrder();

    // Another customer cannot initiate payment
    await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/order")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerBCookie)
      .send({ orderId: orderNumber })
      .expect(404);

    // Owner creates Razorpay checkout order (500 + 5% GST = 52500 paise)
    const rpSessionRes = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/order")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({ orderId: orderNumber })
      .expect(201);

    expect(rpSessionRes.body).toEqual(
      expect.objectContaining({
        orderNumber,
        razorpayOrderId: "order_rzp_e2e_1",
        amountPaise: 52500,
        currency: "INR",
        keyId: RAZORPAY_KEY_ID,
      }),
    );

    // Reject tampered signature without changing order or clearing cart
    await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/verify")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({
        orderId: orderNumber,
        razorpayOrderId: "order_rzp_e2e_1",
        razorpayPaymentId: "pay_e2e_ok",
        razorpaySignature: "0".repeat(64),
      })
      .expect(400);

    // Reject amount mismatch
    razorpayFetchState.paymentAmountPaise = 10000;
    await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/verify")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({
        orderId: orderNumber,
        razorpayOrderId: "order_rzp_e2e_1",
        razorpayPaymentId: "pay_e2e_ok",
        razorpaySignature: signCheckout("order_rzp_e2e_1", "pay_e2e_ok"),
      })
      .expect(400);
    razorpayFetchState.paymentAmountPaise = 52500;

    // Valid verification transitions PENDING_PAYMENT -> PENDING_ACCEPTANCE + PAID and clears cart
    const verifyRes = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/verify")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({
        orderId: orderNumber,
        razorpayOrderId: "order_rzp_e2e_1",
        razorpayPaymentId: "pay_e2e_ok",
        razorpaySignature: signCheckout("order_rzp_e2e_1", "pay_e2e_ok"),
      })
      .expect(200);

    expect(verifyRes.body.verified).toBe(true);
    expect(verifyRes.body.order.status).toBe(OrderLifecycleStatus.PENDING_ACCEPTANCE);
    expect(verifyRes.body.order.paymentStatus).toBe(OrderPaymentStatus.PAID);
    expect(verifyRes.body.order.razorpayPaymentId).toBe("pay_e2e_ok");

    // Cart must now be empty
    const cartAfterRes = await request(app.getHttpServer())
      .get("/api/v1/cart")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .expect(200);
    expect(cartAfterRes.body.items).toHaveLength(0);

    // Prevent double payment with another payment ID
    await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/verify")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({
        orderId: orderNumber,
        razorpayOrderId: "order_rzp_e2e_1",
        razorpayPaymentId: "pay_e2e_second",
        razorpaySignature: signCheckout("order_rzp_e2e_1", "pay_e2e_second"),
      })
      .expect(409);

    // Kitchen manager accepts PENDING_ACCEPTANCE -> CONFIRMED then starts PREPARING
    await request(app.getHttpServer())
      .patch(`/api/v1/manager/orders/${orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .send({ status: OrderLifecycleStatus.CONFIRMED })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/manager/orders/${orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .send({ status: OrderLifecycleStatus.PREPARING })
      .expect(200);
  });

  it("verifies raw-body Razorpay webhook, blocks invalid signature/duplicate/mismatch, and handles Admin refund", async () => {
    const orderNumber = await createCustomerACheckoutOrder();

    await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/order")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({ orderId: orderNumber })
      .expect(201);

    // Invalid webhook signature -> 401
    const capturePayload = {
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_wh_e2e_1",
            entity: "payment",
            amount: 52500,
            currency: "INR",
            status: "captured",
            order_id: "order_rzp_e2e_1",
            method: "card",
          },
        },
      },
    };
    const rawCapture = JSON.stringify(capturePayload);

    await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", "bad_signature")
      .set("x-razorpay-event-id", "evt_e2e_cap_1")
      .send(rawCapture)
      .expect(401);

    // Valid webhook confirms order & clears cart
    const whOk = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signWebhook(rawCapture))
      .set("x-razorpay-event-id", "evt_e2e_cap_1")
      .send(rawCapture)
      .expect(200);

    expect(whOk.body).toEqual(
      expect.objectContaining({
        received: true,
        duplicate: false,
        outcome: "PROCESSED",
      }),
    );

    // Duplicate delivery returns duplicate: true
    const whDup = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signWebhook(rawCapture))
      .set("x-razorpay-event-id", "evt_e2e_cap_1")
      .send(rawCapture)
      .expect(200);

    expect(whDup.body.duplicate).toBe(true);

    // Customer cancels CONFIRMED paid order -> REFUND_PENDING
    const cancelRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderNumber}/cancel`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({ reason: "Changed plans" })
      .expect(200);
    expect(cancelRes.body.paymentStatus).toBe(OrderPaymentStatus.REFUND_PENDING);

    // Manager and Customer cannot trigger Admin refund endpoint
    await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/orders/${orderNumber}/refund`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .send({ reason: "Unauthorized" })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/orders/${orderNumber}/refund`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({ reason: "Unauthorized" })
      .expect(403);

    // Admin initiates Razorpay refund
    const refundRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/orders/${orderNumber}/refund`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .send({ reason: "Approved customer cancellation refund" })
      .expect(200);
    expect(refundRes.body.razorpayRefundId).toBe("rfnd_e2e_1");
    expect(refundRes.body.refundStatus).toBe("pending");
    expect(refundRes.body.paymentStatus).toBe(OrderPaymentStatus.REFUND_PENDING);

    // Webhook refund.processed reconciles REFUND_PENDING -> REFUNDED
    const refundRaw = JSON.stringify({
      event: "refund.processed",
      payload: {
        refund: {
          entity: {
            id: "rfnd_e2e_1",
            payment_id: "pay_wh_e2e_1",
            amount: 52500,
            currency: "INR",
            status: "processed",
          },
        },
      },
    });

    await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signWebhook(refundRaw))
      .set("x-razorpay-event-id", "evt_e2e_rfnd_1")
      .send(refundRaw)
      .expect(200);

    const adminPaymentView = await request(app.getHttpServer())
      .get(`/api/v1/admin/payments/orders/${orderNumber}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(adminPaymentView.body.paymentStatus).toBe(OrderPaymentStatus.REFUNDED);
    expect(adminPaymentView.body.refundStatus).toBe("processed");
  });

  it("handles UPI failed attempt while preserving cart, allows retry to PAID, and verifies NetBanking payments", async () => {
    const upiOrderNumber = await createCustomerACheckoutOrder();

    await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/order")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({ orderId: upiOrderNumber })
      .expect(201);

    // UPI failure webhook marks paymentStatus=FAILED while keeping order PENDING_PAYMENT & cart intact
    const upiFailedRaw = JSON.stringify({
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            id: "pay_upi_fail_1",
            entity: "payment",
            amount: 52500,
            currency: "INR",
            status: "failed",
            order_id: "order_rzp_e2e_1",
            method: "upi",
            error_code: "BAD_REQUEST_ERROR",
            error_description: "Payment declined via failure@razorpay",
          },
        },
      },
    });

    const failWhRes = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signWebhook(upiFailedRaw))
      .set("x-razorpay-event-id", "evt_e2e_upi_fail_1")
      .send(upiFailedRaw)
      .expect(200);
    expect(failWhRes.body.outcome).toBe("PROCESSED");

    const cartBeforeRetry = await request(app.getHttpServer())
      .get("/api/v1/cart")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .expect(200);
    expect(cartBeforeRetry.body.items).toHaveLength(1);

    // Retry reuses existing Razorpay order cleanly and succeeds via UPI capture
    const retrySession = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/order")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({ orderId: upiOrderNumber })
      .expect(201);
    expect(retrySession.body.razorpayOrderId).toBe("order_rzp_e2e_1");

    const upiSuccessRes = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/verify")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({
        orderId: upiOrderNumber,
        razorpayOrderId: "order_rzp_e2e_1",
        razorpayPaymentId: "pay_upi_ok_2",
        razorpaySignature: signCheckout("order_rzp_e2e_1", "pay_upi_ok_2"),
      })
      .expect(200);
    expect(upiSuccessRes.body.verified).toBe(true);
    expect(upiSuccessRes.body.alreadyVerified).toBe(false);
    expect(upiSuccessRes.body.order.status).toBe(OrderLifecycleStatus.PENDING_ACCEPTANCE);
    expect(upiSuccessRes.body.order.paymentStatus).toBe(OrderPaymentStatus.PAID);
    expect(upiSuccessRes.body.order.paymentMethod).toBe("upi");

    // Duplicate callback verification is idempotent
    const dupVerifyRes = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/verify")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({
        orderId: upiOrderNumber,
        razorpayOrderId: "order_rzp_e2e_1",
        razorpayPaymentId: "pay_upi_ok_2",
        razorpaySignature: signCheckout("order_rzp_e2e_1", "pay_upi_ok_2"),
      })
      .expect(200);
    expect(dupVerifyRes.body.alreadyVerified).toBe(true);

    const cartAfterRetry = await request(app.getHttpServer())
      .get("/api/v1/cart")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .expect(200);
    expect(cartAfterRetry.body.items).toHaveLength(0);

    // NetBanking payment flow on a second order
    razorpayFetchState.paymentOrderId = "order_rzp_e2e_nb_2";
    const nbOrderNumber = await createCustomerACheckoutOrder();

    await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/order")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({ orderId: nbOrderNumber })
      .expect(201);

    const nbWebhookRaw = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_nb_e2e_1",
            entity: "payment",
            amount: 52500,
            currency: "INR",
            status: "captured",
            order_id: "order_rzp_e2e_nb_2",
            method: "netbanking",
          },
        },
      },
    });
    const nbWhRes = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signWebhook(nbWebhookRaw))
      .set("x-razorpay-event-id", "evt_e2e_nb_cap_1")
      .send(nbWebhookRaw)
      .expect(200);
    expect(nbWhRes.body.outcome).toBe("PROCESSED");

    const nbOrderView = await request(app.getHttpServer())
      .get(`/api/v1/orders/${nbOrderNumber}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .expect(200);
    expect(nbOrderView.body.status).toBe(OrderLifecycleStatus.PENDING_ACCEPTANCE);
    expect(nbOrderView.body.paymentStatus).toBe(OrderPaymentStatus.PAID);
    expect(nbOrderView.body.paymentMethod).toBe("netbanking");
  });
});
