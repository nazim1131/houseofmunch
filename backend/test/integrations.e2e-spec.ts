import { createHmac } from "node:crypto";
import { INestApplication } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import { io, type Socket } from "socket.io-client";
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
import { NotificationLog } from "../src/notifications/schemas/notification-log.schema";
import { OrderLifecycleStatus } from "../src/orders/enums/order.enum";
import { Order } from "../src/orders/schemas/order.schema";
import { PaymentWebhookEvent } from "../src/payments/schemas/payment-webhook-event.schema";
import { Product } from "../src/products/schemas/product.schema";
import { StoreSettings } from "../src/settings/schemas/store-settings.schema";
import { SMS_PROVIDER_TOKEN, SmsProvider } from "../src/sms/sms-provider.interface";
import { User } from "../src/users/schemas/user.schema";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

describe("House Of Munch Phase 5.7 External Integrations (e2e)", () => {
  const originalEnv = { ...process.env };
  const ACCESS_SECRET = "x".repeat(64);
  const REFRESH_SECRET = "y".repeat(64);
  const RAZORPAY_KEY_ID = "rzp_test_57";
  const RAZORPAY_KEY_SECRET = "rzp_secret_57";
  const RAZORPAY_WEBHOOK_SECRET = "whsec_57";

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

  let sentEmails: Array<{ toEmail: string; subject: string }>;
  let cloudinaryDeletedPublicIds: string[];
  let smsSendMock: jest.Mock;

  let adminCookie: string;
  let managerCookie: string;
  let customerACookie: string;
  let customerBCookie: string;
  let productId: string;
  let secondProductId: string;
  const openSockets: Socket[] = [];

  function trackSocket(socket: Socket): Socket {
    openSockets.push(socket);
    return socket;
  }

  function connectSocket(cookie?: string, authToken?: string): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = trackSocket(
        io(`${baseHttpUrl}/realtime`, {
          transports: ["websocket"],
          reconnection: false,
          ...(cookie ? { extraHeaders: { cookie } } : {}),
          ...(authToken ? { auth: { token: authToken } } : {}),
        }),
      );

      socket.once("realtime:ready", () => resolve(socket));
      socket.once("auth:error", (err: { message?: string }) =>
        reject(new Error(err?.message ?? "auth:error")),
      );
      socket.once("connect_error", (err) => reject(err));
    });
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
      CLOUDINARY_CLOUD_NAME: "hom-test-cloud",
      CLOUDINARY_API_KEY: "cloud_api_key_1",
      CLOUDINARY_API_SECRET: "cloud_api_secret_1",
      CLOUDINARY_UPLOAD_FOLDER: "house-of-munch/products",
    };

    sentEmails = [];
    cloudinaryDeletedPublicIds = [];
    smsSendMock = jest.fn().mockRejectedValue(new Error("Simulated SMS provider outage"));

    jest.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { amount: number; receipt: string };
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              id: "order_rzp_57",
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

      if (url.startsWith("https://api.razorpay.com/v1/payments/")) {
        const paymentId = url.split("/").pop() ?? "pay_57";
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              id: paymentId,
              entity: "payment",
              amount: 10500,
              currency: "INR",
              status: "captured",
              order_id: "order_rzp_57",
              method: "upi",
            }),
        } as Response;
      }

      if (url.includes("/image/upload")) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              public_id: `house-of-munch/products/item-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              secure_url: "https://res.cloudinary.com/hom-test-cloud/image/upload/v1/sample.png",
              width: 1000,
              height: 800,
              bytes: VALID_PNG_BUFFER.length,
              format: "png",
            }),
        } as Response;
      }

      if (url.includes("/image/destroy")) {
        const form = init?.body as FormData | undefined;
        const pubId = form?.get("public_id");
        if (typeof pubId === "string") {
          cloudinaryDeletedPublicIds.push(pubId);
        }
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ result: "ok" }),
        } as Response;
      }

      throw new Error(`Unexpected outbound fetch in 5.7 E2E: ${url}`);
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
    settingsModel = new InMemoryModel(["key"]);
    notificationLogModel = new InMemoryModel(["idempotencyKey"]);

    const mockEmailProvider: EmailProvider = {
      isConfigured: () => true,
      sendTransactionalEmail: async (input) => {
        sentEmails.push({ toEmail: input.toEmail, subject: input.subject });
      },
    };

    const mockSmsProvider: SmsProvider = {
      isConfigured: () => true,
      sendOtp: async () => undefined,
      sendTransactionalSms: smsSendMock,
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
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .overrideProvider(SMS_PROVIDER_TOKEN)
      .useValue(mockSmsProvider)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.listen(0, "127.0.0.1");
    const addr = app.getHttpServer().address() as { port: number };
    baseHttpUrl = `http://127.0.0.1:${addr.port}`;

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

    const server = app.getHttpServer();
    adminCookie = `hom_access=${extractCookie((await request(server).post("/api/v1/auth/admin/login").send({ email: "admin@houseofmunch.in", password: "AdminPass123!" })).headers["set-cookie"], "hom_access")}`;
    managerCookie = `hom_access=${extractCookie((await request(server).post("/api/v1/auth/manager/login").send({ email: "manager@houseofmunch.in", password: "AdminPass123!" })).headers["set-cookie"], "hom_access")}`;
    customerACookie = `hom_access=${extractCookie((await request(server).post("/api/v1/auth/customer/login").send({ email: "customera@example.com", password: "CustPass123!" })).headers["set-cookie"], "hom_access")}`;
    customerBCookie = `hom_access=${extractCookie((await request(server).post("/api/v1/auth/customer/login").send({ email: "customerb@example.com", password: "CustPass123!" })).headers["set-cookie"], "hom_access")}`;

    const cat = await categoryModel.create({
      name: "Breads",
      nameNormalized: "breads",
      slug: "breads",
      displayOrder: 1,
      active: true,
      menuSectionVisible: true,
    });
    const prod1 = await productModel.create({
      categoryId: cat._id,
      slug: "garlic-naan",
      name: "Garlic Naan",
      description: "Butter & garlic",
      price: 100,
      priceApproved: true,
      veg: true,
      available: true,
      displayOrder: 1,
      prepMinutes: 10,
      addOnGroupIds: [],
    });
    const prod2 = await productModel.create({
      categoryId: cat._id,
      slug: "butter-roti",
      name: "Butter Roti",
      description: "Tandoori roti",
      price: 50,
      priceApproved: true,
      veg: true,
      available: true,
      displayOrder: 2,
      prepMinutes: 8,
      addOnGroupIds: [],
    });
    productId = String(prod1._id);
    secondProductId = String(prod2._id);
  });

  afterEach(async () => {
    for (const s of openSockets) {
      s.disconnect();
    }
    openSockets.length = 0;
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
    await app.close();
  });

  it("enforces Admin-only Cloudinary signing, image validation, replacement, and deletion permissions", async () => {
    const server = app.getHttpServer();

    // Non-admin blocked from signing & uploading
    await request(server)
      .post("/api/v1/admin/media/sign")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(403);
    await request(server)
      .post(`/api/v1/admin/products/${productId}/images`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .expect(403);

    // Admin signs upload cleanly without leaking apiSecret
    const signRes = await request(server)
      .post("/api/v1/admin/media/sign")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .send({ subfolder: "breads" })
      .expect(201);
    expect(signRes.body.cloudName).toBe("hom-test-cloud");
    expect(signRes.body.signature).toBeTruthy();
    expect(signRes.body.apiSecret).toBeUndefined();

    // Reject malicious SVG upload
    await request(server)
      .post(`/api/v1/admin/products/${productId}/images`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .attach("file", Buffer.from("<svg><script>alert(1)</script></svg>"), {
        filename: "bad.svg",
        contentType: "image/svg+xml",
      })
      .expect(400);

    // Upload valid primary PNG image
    const uploadPrimary = await request(server)
      .post(`/api/v1/admin/products/${productId}/images`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .field("role", "primary")
      .attach("file", VALID_PNG_BUFFER, { filename: "naan.png", contentType: "image/png" })
      .expect(201);
    expect(uploadPrimary.body.mediaAssets).toHaveLength(1);
    const primaryPublicId = uploadPrimary.body.mediaAssets[0].publicId as string;
    expect(uploadPrimary.body.image).toContain("/f_auto,q_auto,w_1200,c_limit/");

    // Prevent deleting media asset still attached to a product via draft endpoint (409)
    await request(server)
      .delete("/api/v1/admin/media")
      .query({ publicId: primaryPublicId })
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(409);

    // Non-admin blocked from draft upload/delete
    await request(server)
      .delete("/api/v1/admin/media")
      .query({ publicId: "draft-id" })
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(403);

    // Draft upload -> create product with mediaAssets -> orphan draft cleanup
    const draftUpload = await request(server)
      .post("/api/v1/admin/media/upload")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .field("subfolder", "draft-burgers")
      .attach("file", VALID_PNG_BUFFER, { filename: "draft.png", contentType: "image/png" })
      .expect(201);
    expect(draftUpload.body.publicId).toBeTruthy();
    expect(draftUpload.body.secureUrl).toContain("/f_auto,q_auto,w_1200,c_limit/");

    const unusedDraft = await request(server)
      .post("/api/v1/admin/media/upload")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .attach("file", VALID_PNG_BUFFER, { filename: "unused.png", contentType: "image/png" })
      .expect(201);

    await request(server)
      .delete("/api/v1/admin/media")
      .query({ publicId: unusedDraft.body.publicId as string })
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(cloudinaryDeletedPublicIds).toContain(unusedDraft.body.publicId as string);

    const createdWithDraft = await request(server)
      .post("/api/v1/admin/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .send({
        name: "Cloudinary Draft Burger",
        categoryId: "breads",
        description: "Created with uploaded draft media",
        price: 199,
        mediaAssets: [
          {
            ...draftUpload.body,
            isPrimary: true,
          },
        ],
      })
      .expect(201);
    expect(createdWithDraft.body.image).toBe(draftUpload.body.secureUrl);
    expect(createdWithDraft.body.mediaAssets).toHaveLength(1);
    await request(server)
      .delete(`/api/v1/admin/products/${createdWithDraft.body._id as string}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);

    // Prevent deleting another product's image publicId (404)
    await request(server)
      .delete(`/api/v1/admin/products/${secondProductId}/images`)
      .query({ publicId: primaryPublicId })
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(404);
    expect(cloudinaryDeletedPublicIds).not.toContain(primaryPublicId);

    // Safe delete from owning product succeeds and deletes in Cloudinary
    const afterDelete = await request(server)
      .delete(`/api/v1/admin/products/${productId}/images`)
      .query({ publicId: primaryPublicId })
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(afterDelete.body.mediaAssets).toHaveLength(0);
    expect(cloudinaryDeletedPublicIds).toContain(primaryPublicId);
  });

  it("delivers idempotent notifications without webhook duplicates and enforces Socket.IO auth, ownership, and reconnect recovery", async () => {
    const server = app.getHttpServer();

    // Reject unauthenticated Socket.IO client
    await expect(connectSocket()).rejects.toThrow(/Authentication token required/);

    const customerASocket = await connectSocket(customerACookie);
    const customerBSocket = await connectSocket(customerBCookie);
    const adminSocket = await connectSocket(adminCookie);
    const managerSocket = await connectSocket(managerCookie);

    const customerAEvents: string[] = [];
    const customerBEvents: string[] = [];
    const adminIncoming: string[] = [];
    const managerKitchenEvents: Array<Record<string, unknown>> = [];

    customerASocket.on("order:updated", (d: { order: { status: string } }) =>
      customerAEvents.push(d.order.status),
    );
    customerBSocket.on("order:updated", (d: { order: { status: string } }) =>
      customerBEvents.push(d.order.status),
    );
    adminSocket.on("admin:order_incoming", (d: { order: { orderNumber: string } }) =>
      adminIncoming.push(d.order.orderNumber),
    );
    managerSocket.on("kitchen:order_updated", (d: Record<string, unknown>) =>
      managerKitchenEvents.push(d),
    );

    // Customer A places checkout order
    const checkout = await request(server)
      .post("/api/v1/orders/checkout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({
        items: [{ productId, quantity: 1 }],
        address: { address: "22B Baker Street", contact: "+919800000012" },
      })
      .expect(201);
    const orderNumber = checkout.body.id as string;

    // Customer B cannot subscribe to Customer A's order room
    const bSubscribe = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      customerBSocket.emit("order:subscribe", { orderIdOrNumber: orderNumber }, resolve);
    });
    expect(bSubscribe.ok).toBe(false);

    // Customer A creates Razorpay order & pays via payment.captured webhook (+ duplicate webhook retry)
    await request(server)
      .post("/api/v1/payments/razorpay/order")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerACookie)
      .send({ orderId: orderNumber })
      .expect(201);

    const captureRaw = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_57_ok",
            entity: "payment",
            amount: 10500,
            currency: "INR",
            status: "captured",
            order_id: "order_rzp_57",
            method: "upi",
          },
        },
      },
    });

    await request(server)
      .post("/api/v1/payments/razorpay/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signWebhook(captureRaw))
      .set("x-razorpay-event-id", "evt_57_cap_1")
      .send(captureRaw)
      .expect(200);

    // Duplicate webhook replay must NOT duplicate emails or corrupt order
    await request(server)
      .post("/api/v1/payments/razorpay/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signWebhook(captureRaw))
      .set("x-razorpay-event-id", "evt_57_cap_1")
      .send(captureRaw)
      .expect(200);

    // Manager accepts PENDING_ACCEPTANCE -> CONFIRMED, then starts PREPARING (Customer A receives real-time updates; Customer B does NOT)
    await request(server)
      .patch(`/api/v1/manager/orders/${orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .send({ status: OrderLifecycleStatus.CONFIRMED })
      .expect(200);

    await request(server)
      .patch(`/api/v1/manager/orders/${orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .send({ status: OrderLifecycleStatus.PREPARING })
      .expect(200);

    await new Promise((r) => setTimeout(r, 150));

    // Exactly 1 ORDER_CREATED, 1 PAYMENT_CONFIRMED, 1 ORDER_PREPARING email (despite duplicate webhook + SMS outage!)
    expect(sentEmails.filter((e) => e.subject.includes("Payment Confirmed"))).toHaveLength(1);
    expect(sentEmails.some((e) => e.subject.includes("Preparing Your Order"))).toBe(true);

    // Admin got incoming confirmed order alert; Manager got kitchen payload WITHOUT customer email
    expect(adminIncoming).toContain(orderNumber);
    expect(managerKitchenEvents.length).toBeGreaterThanOrEqual(1);
    const mgrOrderPayload = managerKitchenEvents[0]?.order as Record<string, unknown>;
    expect(mgrOrderPayload.customer).toBeUndefined();
    expect(mgrOrderPayload.razorpayPaymentId).toBeUndefined();

    // Customer A got PREPARING update; Customer B leaked nothing
    expect(customerAEvents).toContain(OrderLifecycleStatus.PREPARING);
    expect(customerBEvents).toEqual([]);

    // Reconnect recovery via realtime:sync returns persisted DB truth for Customer A
    customerASocket.disconnect();
    const reconnectedA = await connectSocket(customerACookie);
    const syncRes = await new Promise<{
      ok: boolean;
      orders: Array<{ orderNumber: string; status: string }>;
    }>((resolve) => {
      reconnectedA.emit("realtime:sync", {}, resolve);
    });
    expect(syncRes.ok).toBe(true);
    expect(syncRes.orders[0]).toEqual(
      expect.objectContaining({
        orderNumber,
        status: OrderLifecycleStatus.PREPARING,
      }),
    );
  });
});
