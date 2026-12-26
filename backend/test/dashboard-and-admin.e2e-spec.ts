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
import { StoreSettings } from "../src/settings/schemas/store-settings.schema";
import { User } from "../src/users/schemas/user.schema";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("House Of Munch Phase 5.6 Admin & Manager Dashboard APIs (e2e)", () => {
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

  let adminCookie: string;
  let managerCookie: string;
  let customerCookie: string;
  let adminUserId: string;
  let customerUserId: string;
  let productId: string;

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
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();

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
    adminUserId = String(adminUser._id);

    await userModel.create({
      name: "Rohan Verma",
      email: "manager@houseofmunch.in",
      phone: "+919800000011",
      passwordHash: adminHash,
      role: Role.MANAGER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.MANAGER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });

    const customerUser = await userModel.create({
      name: "Priya Nair",
      email: "priya@example.com",
      phone: "+919800000012",
      passwordHash: custHash,
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });
    customerUserId = String(customerUser._id);

    const adminLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/admin/login")
      .send({ email: "admin@houseofmunch.in", password: "AdminPass123!" })
      .expect(200);
    adminCookie = `hom_access=${extractCookie(adminLogin.headers["set-cookie"], "hom_access")}`;

    const mgrLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "AdminPass123!" })
      .expect(200);
    managerCookie = `hom_access=${extractCookie(mgrLogin.headers["set-cookie"], "hom_access")}`;

    const custLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/customer/login")
      .send({ email: "priya@example.com", password: "CustPass123!" })
      .expect(200);
    customerCookie = `hom_access=${extractCookie(custLogin.headers["set-cookie"], "hom_access")}`;

    const cat = await categoryModel.create({
      name: "Breads",
      nameNormalized: "breads",
      slug: "breads",
      description: "Fresh flatbreads",
      displayOrder: 1,
      active: true,
      menuSectionVisible: true,
    });
    const prod = await productModel.create({
      categoryId: cat._id,
      slug: "garlic-naan",
      name: "Garlic Naan",
      description: "Butter & garlic",
      imageUrl: "",
      additionalImageUrls: [],
      price: 100,
      priceApproved: true,
      veg: true,
      available: true,
      featured: false,
      popular: true,
      displayOrder: 1,
      prepMinutes: 10,
      addOnGroupIds: [],
    });
    productId = String(prod._id);

    const itemSnapshot = {
      productId,
      productSlug: "garlic-naan",
      name: "Garlic Naan",
      veg: true,
      quantity: 2,
      unitBasePricePaise: 10000,
      unitAddOnsPricePaise: 0,
      unitPricePaise: 10000,
      lineTotalPaise: 20000,
      unitPrice: 100,
      lineTotal: 200,
      note: "",
      addOns: [],
    };

    // Valid Paid Order -> 21000 paise (210 INR)
    await orderModel.create({
      orderNumber: "HOM-5601",
      customerId: customerUser._id,
      customer: { name: "Priya Nair", email: "priya@example.com", phone: "+919800000012" },
      delivery: { address: "Sector 12, Noida", landmark: "Metro Gate", contact: "+919800000012" },
      manualDispatch: { booked: false },
      items: [itemSnapshot],
      currency: "INR",
      itemsSubtotalPaise: 20000,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 20000,
      deliveryFeePaise: 0,
      taxTotalPaise: 1000,
      totalPaise: 21000,
      itemsSubtotal: 200,
      addOnsSubtotal: 0,
      subtotal: 200,
      deliveryFee: 0,
      taxTotal: 10,
      total: 210,
      taxLines: [],
      orderNotes: "",
      prepMinutes: 15,
      prepExtensionMinutes: 0,
      status: OrderLifecycleStatus.CONFIRMED,
      paymentStatus: OrderPaymentStatus.PAID,
      razorpayOrderId: "order_paid_1",
      razorpayPaymentId: "pay_paid_1",
      statusHistory: [],
    });

    // Unpaid / Failed Order -> MUST NOT contribute to revenue
    await orderModel.create({
      orderNumber: "HOM-5602",
      customerId: customerUser._id,
      customer: { name: "Priya Nair", email: "priya@example.com", phone: "+919800000012" },
      delivery: { address: "Sector 12, Noida", landmark: "Metro Gate", contact: "+919800000012" },
      manualDispatch: { booked: false },
      items: [itemSnapshot],
      currency: "INR",
      itemsSubtotalPaise: 20000,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 20000,
      deliveryFeePaise: 0,
      taxTotalPaise: 1000,
      totalPaise: 21000,
      itemsSubtotal: 200,
      addOnsSubtotal: 0,
      subtotal: 200,
      deliveryFee: 0,
      taxTotal: 10,
      total: 210,
      taxLines: [],
      orderNotes: "",
      prepMinutes: 15,
      prepExtensionMinutes: 0,
      status: OrderLifecycleStatus.PENDING_PAYMENT,
      paymentStatus: OrderPaymentStatus.FAILED,
      paymentFailureReason: "Timeout",
      statusHistory: [],
    });
  });

  afterEach(async () => {
    process.env = { ...originalEnv };
    await app.close();
  });

  it("enforces strict RBAC boundaries across Admin, Manager, Customer, and unauthenticated callers", async () => {
    const server = app.getHttpServer();

    // Unauthenticated rejected (401)
    await request(server).get("/api/v1/admin/dashboard").expect(401);
    await request(server).get("/api/v1/admin/customers").expect(401);
    await request(server).get("/api/v1/admin/settings").expect(401);
    await request(server).get("/api/v1/manager/dashboard").expect(401);

    // Customer rejected (403)
    await request(server)
      .get("/api/v1/admin/dashboard")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerCookie)
      .expect(403);
    await request(server)
      .get("/api/v1/manager/dashboard")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerCookie)
      .expect(403);

    // Manager blocked from ALL Admin-only endpoints (403)
    await request(server)
      .get("/api/v1/admin/dashboard")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(403);
    await request(server)
      .get("/api/v1/admin/analytics")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(403);
    await request(server)
      .get("/api/v1/admin/customers")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(403);
    await request(server)
      .get("/api/v1/admin/settings")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(403);
    await request(server)
      .get("/api/v1/admin/staff")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(403);
    await request(server)
      .get("/api/v1/admin/payments")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(403);
    await request(server)
      .get("/api/v1/admin/delivery")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(403);
    await request(server)
      .patch("/api/v1/admin/orders/HOM-5601/delivery")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .send({ booked: true })
      .expect(403);
    await request(server)
      .patch(`/api/v1/admin/products/${productId}/availability`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .send({ available: false })
      .expect(403);

    // Manager cannot reject or cancel orders directly (400)
    await request(server)
      .patch("/api/v1/manager/orders/HOM-5601/status")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .send({ status: OrderLifecycleStatus.REJECTED, reason: "Out of stock" })
      .expect(400);
  });

  it("serves Admin dashboard, analytics, customer management, staff, settings, and Manager operational APIs", async () => {
    const server = app.getHttpServer();

    // Admin Dashboard counts only PAID revenue (21000 paise)
    const dash = await request(server)
      .get("/api/v1/admin/dashboard")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(dash.body.ordersSummary.totalOrders).toBe(2);
    expect(dash.body.ordersSummary.confirmedCount).toBe(1);
    expect(dash.body.ordersSummary.pendingPaymentCount).toBe(1);
    expect(dash.body.revenueSummary.paidOrdersCount).toBe(1);
    expect(dash.body.revenueSummary.paidRevenuePaise).toBe(21000);
    expect(dash.body.revenueSummary.failedPaymentsCount).toBe(1);
    expect(dash.body.customerSummary.totalCustomers).toBe(1);

    // Admin Analytics + reversed date validation
    await request(server)
      .get("/api/v1/admin/analytics?from=2026-12-31&to=2026-12-01")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(400);

    const analytics = await request(server)
      .get("/api/v1/admin/analytics")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(analytics.body.summary.paidRevenuePaise).toBe(21000);
    expect(analytics.body.categoryBreakdown[0]).toEqual(
      expect.objectContaining({ categoryName: "Breads", sharePercent: 100 }),
    );

    // Admin Payments & Delivery endpoints
    const payments = await request(server)
      .get("/api/v1/admin/payments")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(payments.body.total).toBe(2);
    expect(payments.body.summary.paidRevenuePaise).toBe(21000);

    const delivery = await request(server)
      .get("/api/v1/admin/delivery")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(delivery.body.total).toBe(1);
    expect(delivery.body.items[0].orderNumber).toBe("HOM-5601");

    // Admin Customer list, search, detail, orders, and safe deactivation
    const customers = await request(server)
      .get("/api/v1/admin/customers?search=priya")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(customers.body.total).toBe(1);
    expect(customers.body.items[0].totalSpendPaise).toBe(21000);
    expect(customers.body.items[0].passwordHash).toBeUndefined();

    // Admin ID is invisible under customer endpoints
    await request(server)
      .get(`/api/v1/admin/customers/${adminUserId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(404);

    const custDetail = await request(server)
      .get(`/api/v1/admin/customers/${customerUserId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(custDetail.body.customer.email).toBe("priya@example.com");
    expect(custDetail.body.recentOrders).toHaveLength(2);

    const custOrders = await request(server)
      .get(`/api/v1/admin/customers/${customerUserId}/orders`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(custOrders.body.total).toBe(2);

    // Admin Staff list omits secrets
    const staffList = await request(server)
      .get("/api/v1/admin/staff")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .expect(200);
    expect(staffList.body).toHaveLength(2);
    expect(staffList.body[0].passwordHash).toBeUndefined();

    // Admin Store Settings GET/PATCH + public status
    await request(server)
      .patch("/api/v1/admin/settings")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .send({ storeOpen: false, supportPhone: "invalid" })
      .expect(400);

    const savedSettings = await request(server)
      .patch("/api/v1/admin/settings")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .send({
        storeOpen: false,
        supportPhone: "+91 98111 22233",
        supportEmail: "care@houseofmunch.in",
        addressLine1: "Shop 4, Main Market",
        city: "Noida",
        state: "Uttar Pradesh",
        pinCode: "201301",
        country: "India",
        openingTime: "11:00 AM",
        closingTime: "11:30 PM",
      })
      .expect(200);
    expect(savedSettings.body.storeOpen).toBe(false);
    expect(savedSettings.body.kitchenAddress).toBe(
      "Shop 4, Main Market, Noida, Uttar Pradesh, 201301, India",
    );

    const pubSettings = await request(server).get("/api/v1/settings/public").expect(200);
    expect(pubSettings.body.storeOpen).toBe(false);
    expect(pubSettings.body.supportPhone).toBe("+91 98111 22233");
    expect(pubSettings.body.supportEmail).toBe("care@houseofmunch.in");
    expect(pubSettings.body.kitchenAddress).toBe(
      "Shop 4, Main Market, Noida, Uttar Pradesh, 201301, India",
    );
    expect(pubSettings.body.taxRatePercent).toBeUndefined();
    expect(pubSettings.body.autoAcceptPaidOrders).toBeUndefined();
    expect(pubSettings.body.deliveryNotes).toBeUndefined();
    expect(pubSettings.body.updatedBy).toBeUndefined();

    // Disable customer revokes active customer session
    const disabled = await request(server)
      .patch(`/api/v1/admin/customers/${customerUserId}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .send({ status: AccountStatus.DISABLED, reason: "Verified request" })
      .expect(200);
    expect(disabled.body.status).toBe(AccountStatus.DISABLED);

    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerCookie)
      .expect(401);

    // Manager operational APIs work without exposing financial/revenue metrics
    const mgrDash = await request(server)
      .get("/api/v1/manager/dashboard")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(200);
    expect(mgrDash.body.queueSummary.confirmedCount).toBe(1);
    expect(mgrDash.body.revenueSummary).toBeUndefined();

    const mgrCust = await request(server)
      .get("/api/v1/manager/customers?search=5601")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(200);
    expect(mgrCust.body.total).toBe(1);
    expect(mgrCust.body.items[0].deliveryArea).toBe("Metro Gate");

    const mgrDelivery = await request(server)
      .get("/api/v1/manager/delivery")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(200);
    expect(mgrDelivery.body.total).toBe(1);

    const mgrMenu = await request(server)
      .get("/api/v1/manager/menu/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", managerCookie)
      .expect(200);
    expect(mgrMenu.body.total).toBe(1);
  });

  it("synchronizes Admin store tax updates directly into checkout quotes and totals", async () => {
    const server = app.getHttpServer();

    // Initially uses env fallback (5% GST on Rs.100 item -> Rs.105 / 10500 paise)
    const initialQuote = await request(server)
      .post("/api/v1/orders/quote")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerCookie)
      .send({ items: [{ productId, quantity: 1 }] })
      .expect(200);
    expect(initialQuote.body.quote.taxTotalPaise).toBe(500);
    expect(initialQuote.body.quote.totalPaise).toBe(10500);
    expect(initialQuote.body.quote.taxLines[0].label).toBe("GST (5%)");

    // Admin updates store tax configuration in database (12%, label "Restaurant GST")
    const updatedSettings = await request(server)
      .patch("/api/v1/admin/settings")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", adminCookie)
      .send({
        taxRatePercent: 12,
        taxLabel: "Restaurant GST",
        taxShortLabel: "RGST",
      })
      .expect(200);
    expect(updatedSettings.body.taxRatePercent).toBe(12);
    expect(updatedSettings.body.taxLabel).toBe("Restaurant GST");

    // Subsequent customer quote & checkout immediately use persisted 12% DB setting
    const nextQuote = await request(server)
      .post("/api/v1/orders/quote")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerCookie)
      .send({ items: [{ productId, quantity: 1 }] })
      .expect(200);
    expect(nextQuote.body.quote.taxTotalPaise).toBe(1200);
    expect(nextQuote.body.quote.totalPaise).toBe(11200);
    expect(nextQuote.body.quote.taxLines[0]).toEqual(
      expect.objectContaining({
        label: "Restaurant GST (12%)",
        shortLabel: "RGST (12%)",
        ratePercent: 12,
        amountPaise: 1200,
      }),
    );

    const checkout = await request(server)
      .post("/api/v1/orders/checkout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", customerCookie)
      .send({
        items: [{ productId, quantity: 1 }],
        address: {
          address: "Flat 4B, Sector 12, Noida",
          contact: "+919800000012",
        },
      })
      .expect(201);
    expect(checkout.body.taxTotalPaise).toBe(1200);
    expect(checkout.body.totalPaise).toBe(11200);
    expect(checkout.body.taxLines[0].label).toBe("Restaurant GST (12%)");
  });
});
