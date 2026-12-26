import { createHmac } from "node:crypto";
import { INestApplication } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { io, type Socket } from "socket.io-client";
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
import { InAppNotification } from "../src/notifications/schemas/in-app-notification.schema";
import { NotificationLog } from "../src/notifications/schemas/notification-log.schema";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../src/orders/enums/order.enum";
import { Order } from "../src/orders/schemas/order.schema";
import { PaymentWebhookEvent } from "../src/payments/schemas/payment-webhook-event.schema";
import { Product } from "../src/products/schemas/product.schema";
import { StoreSettings } from "../src/settings/schemas/store-settings.schema";
import { User } from "../src/users/schemas/user.schema";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("House Of Munch Phase 5.9A Security Hardening & Authorization (e2e)", () => {
  jest.setTimeout(30000);
  const originalEnv = { ...process.env };
  const ACCESS_SECRET = "x".repeat(64);
  const REFRESH_SECRET = "y".repeat(64);
  const RAZORPAY_KEY_ID = "rzp_test_sec59a";
  const RAZORPAY_KEY_SECRET = "rzp_secret_sec59a";
  const RAZORPAY_WEBHOOK_SECRET = "whsec_sec59a";

  let app: INestApplication;
  let baseHttpUrl: string;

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
  let settingsModel: InMemoryModel;
  let notificationLogModel: InMemoryModel;
  let inAppNotificationModel: InMemoryModel;

  let adminCookie: string;
  let managerCookie: string;
  let custACookie: string;
  let custBCookie: string;
  let custAId: string;
  let pricedProductId: string;
  const openSockets: Socket[] = [];

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      MONGODB_URI: "",
      FRONTEND_URL: "https://order.houseofmunch.in",
      CUSTOMER_APP_URL: "https://order.houseofmunch.in",
      ADMIN_APP_URL: "https://admin.houseofmunch.in",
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
    settingsModel = new InMemoryModel(["key"]);
    notificationLogModel = new InMemoryModel(["idempotencyKey"]);
    inAppNotificationModel = new InMemoryModel(["dedupeKey"]);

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
      .overrideProvider(getModelToken(StoreSettings.name))
      .useValue(settingsModel)
      .overrideProvider(getModelToken(NotificationLog.name))
      .useValue(notificationLogModel)
      .overrideProvider(getModelToken(InAppNotification.name))
      .useValue(inAppNotificationModel)
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
    await app.listen(0);
    const addr = app.getHttpServer().address() as { port: number };
    baseHttpUrl = `http://127.0.0.1:${addr.port}`;

    const passwordService = moduleRef.get(PasswordService);
    const staffHash = await passwordService.hash("StaffPass123!");
    const custHash = await passwordService.hash("CustomerPass123!");

    await userModel.create({
      name: "Admin Owner",
      email: "owner@houseofmunch.in",
      phone: "+919800000100",
      passwordHash: staffHash,
      role: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });

    await userModel.create({
      name: "Shift Manager",
      email: "shift@houseofmunch.in",
      phone: "+919800000101",
      passwordHash: staffHash,
      role: Role.MANAGER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.MANAGER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });

    const custA = await userModel.create({
      name: "Customer A",
      email: "custa@example.com",
      phone: "+919800000102",
      passwordHash: custHash,
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
      savedAddresses: [],
      notificationPreferences: { smsOptIn: false, whatsappOptIn: false },
    });
    custAId = String(custA._id);

    await userModel.create({
      name: "Customer B",
      email: "custb@example.com",
      phone: "+919800000103",
      passwordHash: custHash,
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
      savedAddresses: [],
      notificationPreferences: { smsOptIn: false, whatsappOptIn: false },
    });

    const cat = await categoryModel.create({
      name: "Pizza",
      slug: "pizza",
      active: true,
      displayOrder: 1,
    });
    const prod = await productModel.create({
      name: "Margherita",
      slug: "margherita",
      description: "Classic",
      longDescription: "Classic Margherita",
      categoryId: cat._id,
      price: 300,
      priceApproved: true,
      available: true,
    });
    pricedProductId = String(prod._id);

    const aRes = await request(app.getHttpServer())
      .post("/api/v1/auth/admin/login")
      .send({ email: "owner@houseofmunch.in", password: "StaffPass123!" })
      .expect(200);
    adminCookie = extractCookie(aRes.headers["set-cookie"], "hom_access") ?? "";

    const mRes = await request(app.getHttpServer())
      .post("/api/v1/auth/manager/login")
      .send({ email: "shift@houseofmunch.in", password: "StaffPass123!" })
      .expect(200);
    managerCookie = extractCookie(mRes.headers["set-cookie"], "hom_access") ?? "";

    const cARes = await request(app.getHttpServer())
      .post("/api/v1/auth/customer/login")
      .send({ email: "custa@example.com", password: "CustomerPass123!" })
      .expect(200);
    custACookie = extractCookie(cARes.headers["set-cookie"], "hom_access") ?? "";

    const cBRes = await request(app.getHttpServer())
      .post("/api/v1/auth/customer/login")
      .send({ email: "custb@example.com", password: "CustomerPass123!" })
      .expect(200);
    custBCookie = extractCookie(cBRes.headers["set-cookie"], "hom_access") ?? "";
  });

  afterEach(async () => {
    for (const s of openSockets) {
      s.disconnect();
    }
    openSockets.length = 0;
    await app.close();
    process.env = originalEnv;
  });

  it("enforces Helmet security headers and strict CORS origin allowlisting", async () => {
    const healthRes = await request(app.getHttpServer())
      .get("/api/v1/health")
      .set("Origin", "https://order.houseofmunch.in")
      .expect(200);
    expect(healthRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(healthRes.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(healthRes.headers["x-powered-by"]).toBeUndefined();
    expect(healthRes.headers["access-control-allow-origin"]).toBe("https://order.houseofmunch.in");

    const evilOriginRes = await request(app.getHttpServer())
      .get("/api/v1/health")
      .set("Origin", "https://evil-attacker.example")
      .expect(200);
    expect(evilOriginRes.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("blocks horizontal and vertical privilege escalation across REST and Socket.IO", async () => {
    // Unauthenticated callers rejected on protected endpoints
    await request(app.getHttpServer()).get("/api/v1/auth/me").expect(401);
    await request(app.getHttpServer()).get("/api/v1/orders").expect(401);
    await request(app.getHttpServer()).get("/api/v1/admin/dashboard").expect(401);

    // Role injection rejected cleanly by ValidationPipe forbidNonWhitelisted
    await request(app.getHttpServer())
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Attacker",
        email: "attacker@example.com",
        phone: "+919800000999",
        password: "Password123!",
        confirmPassword: "Password123!",
        role: "ADMIN",
      })
      .expect(400);

    // Customer cannot escalate to Admin or Manager routes
    await request(app.getHttpServer())
      .get("/api/v1/admin/dashboard")
      .set("Cookie", [`hom_access=${custACookie}`])
      .expect(403);
    await request(app.getHttpServer())
      .get("/api/v1/manager/orders")
      .set("Cookie", [`hom_access=${custACookie}`])
      .expect(403);
    await request(app.getHttpServer())
      .post("/api/v1/admin/media/sign")
      .set("Cookie", [`hom_access=${custACookie}`])
      .send({ subfolder: "pizza" })
      .expect(403);

    // Manager cannot access Admin-only financial, settings, staff, or menu write endpoints
    await request(app.getHttpServer())
      .get("/api/v1/admin/analytics")
      .set("Cookie", [`hom_access=${managerCookie}`])
      .expect(403);
    await request(app.getHttpServer())
      .patch("/api/v1/admin/settings")
      .set("Cookie", [`hom_access=${managerCookie}`])
      .send({ storeOpen: false })
      .expect(403);
    await request(app.getHttpServer())
      .post("/api/v1/admin/staff")
      .set("Origin", "https://admin.houseofmunch.in")
      .set("Cookie", [`hom_access=${managerCookie}`])
      .send({ name: "X", email: "x@y.com", password: "Password123!", role: Role.ADMIN })
      .expect(403);

    // CSRF protection: cookie-authenticated mutation without Origin or with untrusted Origin is blocked (403)
    await request(app.getHttpServer())
      .post("/api/v1/orders/checkout")
      .set("Cookie", [`hom_access=${custACookie}`])
      .send({ items: [] })
      .expect(403);
    await request(app.getHttpServer())
      .post("/api/v1/orders/checkout")
      .set("Origin", "https://evil.example.com")
      .set("Cookie", [`hom_access=${custACookie}`])
      .send({ items: [] })
      .expect(403);

    // Customer A creates order; Customer B cannot read, cancel, or subscribe to it via REST or Socket.IO
    const createdOrder = await request(app.getHttpServer())
      .post("/api/v1/orders/checkout")
      .set("Origin", "https://order.houseofmunch.in")
      .set("Cookie", [`hom_access=${custACookie}`])
      .set("Idempotency-Key", "sec-order-cust-a")
      .send({
        address: {
          address: "Flat 10, Sample Street",
          landmark: "Gate 1",
          contact: "+919800000102",
        },
        items: [{ productId: pricedProductId, quantity: 1, addOnIds: [] }],
      })
      .expect(201);
    const orderNumber = String(createdOrder.body.orderNumber);

    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}`)
      .set("Cookie", [`hom_access=${custBCookie}`])
      .expect(404);
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderNumber}/cancel`)
      .set("Origin", "https://order.houseofmunch.in")
      .set("Cookie", [`hom_access=${custBCookie}`])
      .send({ reason: "IDOR attempt" })
      .expect(404);

    // Socket.IO cross-customer order:subscribe denied
    const sockB = io(`${baseHttpUrl}/realtime`, {
      transports: ["websocket"],
      reconnection: false,
      extraHeaders: {
        Origin: "https://order.houseofmunch.in",
        Cookie: `hom_access=${custBCookie}`,
      },
    });
    openSockets.push(sockB);
    await new Promise<void>((resolve, reject) => {
      sockB.once("realtime:ready", () => resolve());
      sockB.once("auth:error", (e: { message?: string }) => reject(new Error(e?.message)));
      sockB.once("connect_error", reject);
    });
    const subAck = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      sockB.emit("order:subscribe", { orderIdOrNumber: orderNumber }, resolve);
    });
    expect(subAck.ok).toBe(false);

    // Manager cannot cancel/reject orders via manager status route
    await request(app.getHttpServer())
      .patch(`/api/v1/manager/orders/${orderNumber}/status`)
      .set("Origin", "https://admin.houseofmunch.in")
      .set("Cookie", [`hom_access=${managerCookie}`])
      .send({ status: OrderLifecycleStatus.CANCELLED })
      .expect(400);
  });

  it("enforces global rate limiting on checkout while exempting health probes, and handles malformed notification IDs cleanly", async () => {
    // Exhaust 15/min throttle on /orders/checkout
    for (let i = 0; i < 15; i++) {
      const res = await request(app.getHttpServer())
        .post("/api/v1/orders/checkout")
        .set("Origin", "https://order.houseofmunch.in")
        .set("Cookie", [`hom_access=${custACookie}`])
        .send({});
      expect(res.status).toBe(400);
    }
    await request(app.getHttpServer())
      .post("/api/v1/orders/checkout")
      .set("Origin", "https://order.houseofmunch.in")
      .set("Cookie", [`hom_access=${custACookie}`])
      .send({})
      .expect(429);

    // Health endpoint skips throttling cleanly even when checkout limit is tripped
    await request(app.getHttpServer()).get("/api/v1/health").expect(200);
    const readyRes = await request(app.getHttpServer()).get("/api/v1/health/ready").expect(503);
    expect(readyRes.status).not.toBe(429);

    // Malformed notification ID returns 404 (not 500 CastError)
    await request(app.getHttpServer())
      .patch("/api/v1/notifications/not-a-valid-object-id/read")
      .set("Origin", "https://admin.houseofmunch.in")
      .set("Cookie", [`hom_access=${adminCookie}`])
      .send({ read: true })
      .expect(404);
  });

  it("rejects non-string query-operator payloads in Razorpay webhook and guards cancelled orders from concurrent payment confirmation", async () => {
    // 1. Valid HMAC signed webhook with MongoDB operator object in payment.order_id must be IGNORED safely
    const maliciousPayload = JSON.stringify({
      id: "evt_sec_op_1",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_sec_1",
            order_id: { $ne: null },
            amount: 31500,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });
    const sig = createHmac("sha256", RAZORPAY_WEBHOOK_SECRET)
      .update(Buffer.from(maliciousPayload, "utf8"))
      .digest("hex");

    const webhookAck = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/webhook")
      .set("x-razorpay-signature", sig)
      .set("Content-Type", "application/json")
      .send(maliciousPayload)
      .expect(200);
    expect(webhookAck.body.outcome).toBe("IGNORED");

    // 2. Cancelled order must never be confirmed by a late payment.captured webhook
    await orderModel.create({
      orderNumber: "HOM-SEC-CANCELLED",
      customerId: custAId,
      razorpayOrderId: "order_sec_cancelled",
      customer: { name: "Customer A", email: "custa@example.com", phone: "+919800000102" },
      delivery: { address: "Flat 10", landmark: "Gate 1", contact: "+919800000102" },
      manualDispatch: { booked: false },
      items: [],
      currency: "INR",
      itemsSubtotalPaise: 30000,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 30000,
      deliveryFeePaise: 0,
      taxTotalPaise: 1500,
      totalPaise: 31500,
      taxLines: [],
      status: OrderLifecycleStatus.CANCELLED,
      paymentStatus: OrderPaymentStatus.PENDING,
      prepMinutes: 15,
      prepExtensionMinutes: 0,
    });

    const lateCapture = JSON.stringify({
      id: "evt_sec_late_capture",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_sec_late",
            order_id: "order_sec_cancelled",
            amount: 31500,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });
    const lateSig = createHmac("sha256", RAZORPAY_WEBHOOK_SECRET)
      .update(Buffer.from(lateCapture, "utf8"))
      .digest("hex");

    const lateRes = await request(app.getHttpServer())
      .post("/api/v1/payments/razorpay/webhook")
      .set("x-razorpay-signature", lateSig)
      .set("Content-Type", "application/json")
      .send(lateCapture)
      .expect(200);
    expect(lateRes.body.outcome).toBe("IGNORED");
  });

  it("omits RbacDemoController routes in production environment", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevCookieSecure = process.env.COOKIE_SECURE;
    const prevMongoUri = process.env.MONGODB_URI;
    process.env.NODE_ENV = "production";
    process.env.COOKIE_SECURE = "true";
    process.env.MONGODB_URI = "mongodb+srv://prod:test@cluster.invalid/hom";
    let prodApp: INestApplication | null = null;
    try {
      const prodModuleRef = await Test.createTestingModule({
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
        .overrideProvider(getModelToken(StoreSettings.name))
        .useValue(settingsModel)
        .overrideProvider(getModelToken(NotificationLog.name))
        .useValue(notificationLogModel)
        .overrideProvider(getModelToken(InAppNotification.name))
        .useValue(inAppNotificationModel)
        .overrideProvider(EMAIL_PROVIDER_TOKEN)
        .useValue({ isConfigured: () => false, sendTransactionalEmail: async () => undefined })
        .compile();

      prodApp = prodModuleRef.createNestApplication({ rawBody: true });
      configureApp(prodApp);
      await prodApp.init();

      await request(prodApp.getHttpServer())
        .get("/api/v1/auth/rbac/admin")
        .set("Cookie", [`hom_access=${adminCookie}`])
        .expect(404);
    } finally {
      if (prodApp) await prodApp.close();
      process.env.NODE_ENV = prevNodeEnv;
      process.env.COOKIE_SECURE = prevCookieSecure;
      process.env.MONGODB_URI = prevMongoUri;
    }
  });
});
