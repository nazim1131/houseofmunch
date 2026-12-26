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
import { InAppNotificationsService } from "../src/notifications/in-app-notifications.service";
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

describe("House Of Munch Phase 5.8.1 Gaps A-E (e2e)", () => {
  jest.setTimeout(30000);
  const originalEnv = { ...process.env };
  const ACCESS_SECRET = "x".repeat(64);
  const REFRESH_SECRET = "y".repeat(64);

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
  let settingsModel: InMemoryModel;
  let notificationLogModel: InMemoryModel;
  let inAppNotificationModel: InMemoryModel;
  let inAppNotificationsService: InAppNotificationsService;

  let adminCookie: string;
  let managerCookie: string;
  let customerCookie: string;
  let secondCustomerCookie: string;
  let adminUserId: string;
  let customerUserId: string;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      MONGODB_URI: "",
      FRONTEND_URL: "http://localhost:8081",
      CUSTOMER_APP_URL: "http://localhost:8081",
      ADMIN_APP_URL: "http://localhost:8081",
      JWT_ACCESS_SECRET: ACCESS_SECRET,
      JWT_REFRESH_SECRET: REFRESH_SECRET,
      JWT_ACCESS_TTL: "15m",
      JWT_REFRESH_TTL: "7d",
      COOKIE_SECURE: "false",
      COOKIE_SAME_SITE: "lax",
      TAX_RATE_PERCENT: "5",
      TAX_LABEL: "GST",
      TAX_SHORT_LABEL: "GST",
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

    inAppNotificationsService = moduleRef.get(InAppNotificationsService);
    const passwordService = moduleRef.get(PasswordService);
    const adminHash = await passwordService.hash("AdminPass123!");
    const custHash = await passwordService.hash("CustPass123!");

    const adminUser = await userModel.create({
      name: "Arjun Mehta",
      email: "admin@houseofmunch.in",
      phone: "+919800000010",
      passwordHash: adminHash,
      role: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });
    adminUserId = adminUser._id;

    await userModel.create({
      name: "Kavita Kitchen",
      email: "manager@houseofmunch.in",
      phone: "+919800000011",
      passwordHash: adminHash,
      role: Role.MANAGER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.MANAGER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });

    const customer = await userModel.create({
      name: "Nazim",
      email: "nazim@example.com",
      phone: "+919800000012",
      passwordHash: custHash,
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
      savedAddresses: [],
      notificationPreferences: { smsOptIn: false, whatsappOptIn: false },
    });
    customerUserId = customer._id;

    await userModel.create({
      name: "Second Customer",
      email: "other@example.com",
      phone: "+919800000013",
      passwordHash: custHash,
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
      savedAddresses: [],
      notificationPreferences: { smsOptIn: false, whatsappOptIn: false },
    });

    const adminLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/admin/login")
      .send({ email: "admin@houseofmunch.in", password: "AdminPass123!" })
      .expect(200);
    adminCookie = extractCookie(adminLogin.headers["set-cookie"], "hom_access") ?? "";

    const managerLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "AdminPass123!" })
      .expect(200);
    managerCookie = extractCookie(managerLogin.headers["set-cookie"], "hom_access") ?? "";

    const custLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/customer/login")
      .send({ email: "nazim@example.com", password: "CustPass123!" })
      .expect(200);
    customerCookie = extractCookie(custLogin.headers["set-cookie"], "hom_access") ?? "";

    const secondCustLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/customer/login")
      .send({ email: "other@example.com", password: "CustPass123!" })
      .expect(200);
    secondCustomerCookie = extractCookie(secondCustLogin.headers["set-cookie"], "hom_access") ?? "";
  });

  afterEach(async () => {
    await app.close();
    process.env = originalEnv;
  });

  it("Gap A: supports persistent customer saved addresses CRUD with ownership isolation and default switching", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/auth/me/addresses")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${customerCookie}`])
      .send({
        label: "Home",
        address: "Flat 4B, Sector 12",
        landmark: "Park Gate",
        contact: "+919800000012",
        latitude: 28.6139,
        longitude: 77.209,
        mapPinLabel: "Main Gate",
        deliveryInstructions: "Ring bell twice",
        isDefault: true,
      })
      .expect(201);

    expect(created.body).toHaveLength(1);
    expect(created.body[0]).toMatchObject({
      label: "Home",
      address: "Flat 4B, Sector 12",
      landmark: "Park Gate",
      isDefault: true,
      latitude: 28.6139,
      longitude: 77.209,
    });
    const firstId = String(created.body[0].id);

    const addedSecond = await request(app.getHttpServer())
      .post("/api/v1/auth/me/addresses")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${customerCookie}`])
      .send({
        label: "Office",
        address: "Floor 3, Cyber Hub",
        landmark: "Gate 2",
        isDefault: true,
      })
      .expect(201);
    expect(addedSecond.body).toHaveLength(2);
    expect(addedSecond.body.find((a: { id: string }) => a.id === firstId)?.isDefault).toBe(false);

    // Other customer cannot see or delete Nazim's addresses
    const otherList = await request(app.getHttpServer())
      .get("/api/v1/auth/me/addresses")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${secondCustomerCookie}`])
      .expect(200);
    expect(otherList.body).toEqual([]);

    await request(app.getHttpServer())
      .delete(`/api/v1/auth/me/addresses/${firstId}`)
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${secondCustomerCookie}`])
      .expect(404);

    // Staff roles cannot access customer address endpoints
    await request(app.getHttpServer())
      .get("/api/v1/auth/me/addresses")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${adminCookie}`])
      .expect(403);

    // Re-login confirms addresses persisted in database
    const relogin = await request(app.getHttpServer())
      .post("/api/v1/auth/customer/login")
      .send({ email: "nazim@example.com", password: "CustPass123!" })
      .expect(200);
    const freshCookie = extractCookie(relogin.headers["set-cookie"], "hom_access") ?? "";

    const listed = await request(app.getHttpServer())
      .get("/api/v1/auth/me/addresses")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${freshCookie}`])
      .expect(200);
    expect(listed.body).toHaveLength(2);

    const deleted = await request(app.getHttpServer())
      .delete(`/api/v1/auth/me/addresses/${firstId}`)
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${freshCookie}`])
      .expect(200);
    expect(deleted.body).toHaveLength(1);
    expect(deleted.body[0].isDefault).toBe(true);
  });

  it("Gap B: enforces staff current-password verification, strong password policy, role boundary, and session revocation", async () => {
    // Customer blocked from staff password change endpoint
    await request(app.getHttpServer())
      .post("/api/v1/auth/staff/password/change")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${customerCookie}`])
      .send({
        currentPassword: "CustPass123!",
        newPassword: "NewStrongPass123!",
        confirmPassword: "NewStrongPass123!",
      })
      .expect(403);

    // Wrong current password rejected
    await request(app.getHttpServer())
      .post("/api/v1/auth/staff/password/change")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${managerCookie}`])
      .send({
        currentPassword: "WrongPassword123!",
        newPassword: "ManagerNewPass123!",
        confirmPassword: "ManagerNewPass123!",
      })
      .expect(401);

    // Valid manager password change updates hash, revokes refresh sessions, and clears cookies
    const changed = await request(app.getHttpServer())
      .post("/api/v1/auth/staff/password/change")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${managerCookie}`])
      .send({
        currentPassword: "AdminPass123!",
        newPassword: "ManagerNewPass123!",
        confirmPassword: "ManagerNewPass123!",
      })
      .expect(200);
    expect(changed.body.message).toMatch(/sessions revoked/i);
    expect(changed.body.passwordHash).toBeUndefined();

    // Old password no longer works
    await request(app.getHttpServer())
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "AdminPass123!" })
      .expect(401);

    // New password logs in successfully
    await request(app.getHttpServer())
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "ManagerNewPass123!" })
      .expect(200);

    // Verify all existing manager refresh sessions were revoked
    const activeManagerSessions = sessionModel.items.filter(
      (s) =>
        s.revokedAt === null && String(s.userId) !== adminUserId && String(s.role) === Role.MANAGER,
    );
    // Notice login above created 1 fresh session after revoking earlier sessions
    expect(sessionModel.items.some((s) => s.role === Role.MANAGER && s.revokedAt !== null)).toBe(
      true,
    );
    expect(activeManagerSessions).toHaveLength(1);
  });

  it("Gap C: persists deduplicated in-app notifications with strict role/ownership scoping and read mutations", async () => {
    const orderDoc = await orderModel.create({
      orderNumber: "HOM-9001",
      customerId: customerUserId,
      customer: { name: "Nazim", email: "nazim@example.com", phone: "+919800000012" },
      delivery: { address: "Flat 4B", landmark: "Park Gate", contact: "+919800000012" },
      manualDispatch: { booked: false },
      items: [],
      currency: "INR",
      itemsSubtotalPaise: 25000,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 25000,
      deliveryFeePaise: 0,
      taxTotalPaise: 1250,
      totalPaise: 26250,
      taxLines: [],
      status: OrderLifecycleStatus.CONFIRMED,
      paymentStatus: OrderPaymentStatus.PAID,
      prepMinutes: 20,
      prepExtensionMinutes: 0,
    });

    const commonView = {
      _id: String(orderDoc._id),
      id: "HOM-9001",
      orderNumber: "HOM-9001",
      customerId: customerUserId,
      customer: { name: "Nazim", email: "nazim@example.com", phone: "+919800000012" },
      delivery: { address: "Flat 4B", landmark: "Park Gate", contact: "+919800000012" },
      manualDispatch: { booked: false },
      items: [],
      currency: "INR" as const,
      itemsSubtotalPaise: 25000,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 25000,
      deliveryFeePaise: 0,
      taxTotalPaise: 1250,
      totalPaise: 26250,
      itemsSubtotal: 250,
      addOnsSubtotal: 0,
      subtotal: 250,
      deliveryFee: 0,
      taxTotal: 12.5,
      total: 262.5,
      taxLines: [],
      orderNotes: "",
      prepMinutes: 20,
      prepExtensionMinutes: 0,
      status: OrderLifecycleStatus.CONFIRMED,
      displayStatus: "Accepted",
      paymentStatus: OrderPaymentStatus.PAID,
      canCancel: true,
    };

    // Calling recordOrderEventNotification twice must deduplicate cleanly
    await inAppNotificationsService.recordOrderEventNotification({
      eventType: "PAYMENT_CONFIRMED",
      order: commonView,
    });
    await inAppNotificationsService.recordOrderEventNotification({
      eventType: "PAYMENT_CONFIRMED",
      order: commonView,
    });

    const adminList = await request(app.getHttpServer())
      .get("/api/v1/notifications")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${adminCookie}`])
      .expect(200);
    expect(adminList.body.items).toHaveLength(1);
    expect(adminList.body.unreadCount).toBe(1);
    expect(adminList.body.items[0].orderNumber).toBe("HOM-9001");
    const adminNotifId = String(adminList.body.items[0].id);

    const managerList = await request(app.getHttpServer())
      .get("/api/v1/notifications")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${managerCookie}`])
      .expect(200);
    expect(managerList.body.items).toHaveLength(1);

    // Manager cannot mark Admin's notification read
    await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${adminNotifId}/read`)
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${managerCookie}`])
      .send({ read: true })
      .expect(404);

    // Other customer cannot see Nazim's customer notification
    const otherCustList = await request(app.getHttpServer())
      .get("/api/v1/notifications")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${secondCustomerCookie}`])
      .expect(200);
    expect(otherCustList.body.items).toHaveLength(0);

    // Admin marks notification read -> unreadCount becomes 0
    const marked = await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${adminNotifId}/read`)
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${adminCookie}`])
      .send({ read: true })
      .expect(200);
    expect(marked.body.unreadCount).toBe(0);
    expect(marked.body.notification.read).toBe(true);
  });

  it("Gap D: defaults customer SMS/WhatsApp preferences to false and persists updates safely", async () => {
    const initial = await request(app.getHttpServer())
      .get("/api/v1/auth/me/notification-preferences")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${customerCookie}`])
      .expect(200);

    expect(initial.body).toMatchObject({
      smsOptIn: false,
      whatsappOptIn: false,
      smsProviderConfigured: false,
      whatsappProviderConfigured: false,
      emailNotificationsActive: false,
    });

    const updated = await request(app.getHttpServer())
      .patch("/api/v1/auth/me/notification-preferences")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${customerCookie}`])
      .send({ smsOptIn: true, whatsappOptIn: true })
      .expect(200);
    expect(updated.body.smsOptIn).toBe(true);
    expect(updated.body.whatsappOptIn).toBe(true);
    expect(updated.body.smsProviderConfigured).toBe(false);
    expect(updated.body.whatsappProviderConfigured).toBe(false);
  });

  it("Gap E: exports Admin-only analytics CSV matching summary revenue and neutralizes spreadsheet formula cells", async () => {
    const cat = await categoryModel.create({
      name: "=CMD|' /C calc'!A0",
      nameNormalized: "=cmd",
      slug: "formula-cat",
      status: "ACTIVE",
      displayOrder: 1,
    });
    const prod = await productModel.create({
      name: "+SUM(1,2) Special Pizza",
      slug: "special-pizza",
      categoryId: cat._id,
      pricePaise: 50000,
      priceApproved: true,
      available: true,
    });

    await orderModel.create({
      orderNumber: "HOM-8001",
      customerId: customerUserId,
      customer: { name: "Nazim", email: "nazim@example.com", phone: "+919800000012" },
      delivery: { address: "Flat 4B", landmark: "Gate 1", contact: "+919800000012" },
      manualDispatch: { booked: false },
      items: [
        {
          productId: String(prod._id),
          productSlug: "special-pizza",
          name: "+SUM(1,2) Special Pizza",
          veg: true,
          quantity: 1,
          unitBasePricePaise: 50000,
          unitAddOnsPricePaise: 0,
          unitPricePaise: 50000,
          lineTotalPaise: 50000,
          note: "",
          addOns: [],
        },
      ],
      currency: "INR",
      itemsSubtotalPaise: 50000,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 50000,
      deliveryFeePaise: 0,
      taxTotalPaise: 2500,
      totalPaise: 52500,
      taxLines: [],
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      prepMinutes: 20,
      prepExtensionMinutes: 0,
      createdAt: new Date("2026-12-10T10:00:00Z"),
    });

    // Manager is denied Admin analytics & CSV export
    await request(app.getHttpServer())
      .get("/api/v1/admin/analytics/export?from=2026-12-01&to=2026-12-31")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${managerCookie}`])
      .expect(403);

    const csvRes = await request(app.getHttpServer())
      .get("/api/v1/admin/analytics/export?from=2026-12-01&to=2026-12-31")
      .set("Origin", "http://localhost:8081")
      .set("Cookie", [`hom_access=${adminCookie}`])
      .expect(200);

    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.text).toContain("Section,Metric / Name,Orders Count,Units / Share,INR Amount");
    expect(csvRes.text).toContain(",1,1 paid,525");
    // Formula-leading strings must be neutralized with leading single quote inside CSV cell
    expect(csvRes.text).toContain("'+SUM(1,2) Special Pizza");
    expect(csvRes.text).toContain("'=CMD|' /C calc'!A0");
    expect(csvRes.text).not.toMatch(/^=|\n=|,=/m);
  });
});
