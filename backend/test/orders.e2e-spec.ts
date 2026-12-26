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
import { Product } from "../src/products/schemas/product.schema";
import { User } from "../src/users/schemas/user.schema";
import { UsersService } from "../src/users/users.service";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("House Of Munch Phase 5.4 Cart, Pricing, Checkout & Order Management (e2e)", () => {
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

  let adminCookie: string;
  let managerCookie: string;
  let customerACookie: string;
  let customerBCookie: string;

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
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const usersService = app.get(UsersService);
    const passwordService = app.get(PasswordService);

    await usersService.createStaffAccount({
      name: "Admin Owner",
      email: "admin@houseofmunch.in",
      passwordHash: await passwordService.hash("AdminStrongPass123!"),
      role: Role.ADMIN,
    });
    await usersService.createStaffAccount({
      name: "Kitchen Manager",
      email: "manager@houseofmunch.in",
      passwordHash: await passwordService.hash("ManagerStrongPass123!"),
      role: Role.MANAGER,
    });
    await userModel.create({
      name: "Customer A",
      email: "customera@example.in",
      phone: "+919876543210",
      passwordHash: await passwordService.hash("CustomerPass123!"),
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });
    await userModel.create({
      name: "Customer B",
      email: "customerb@example.in",
      phone: "+919876543211",
      passwordHash: await passwordService.hash("CustomerPass123!"),
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });

    const server = app.getHttpServer();
    const adminLogin = await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "admin@houseofmunch.in", password: "AdminStrongPass123!" })
      .expect(200);
    adminCookie = `hom_access=${extractCookie(adminLogin.headers["set-cookie"], "hom_access")}`;

    const mgrLogin = await request(server)
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "ManagerStrongPass123!" })
      .expect(200);
    managerCookie = `hom_access=${extractCookie(mgrLogin.headers["set-cookie"], "hom_access")}`;

    const loginA = await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "customera@example.in", password: "CustomerPass123!" })
      .expect(200);
    customerACookie = `hom_access=${extractCookie(loginA.headers["set-cookie"], "hom_access")}`;

    const loginB = await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "customerb@example.in", password: "CustomerPass123!" })
      .expect(200);
    customerBCookie = `hom_access=${extractCookie(loginB.headers["set-cookie"], "hom_access")}`;
  });

  afterEach(async () => {
    if (app) await app.close();
    process.env = { ...originalEnv };
  });

  it("enforces auth and RBAC boundaries on cart, checkout, admin orders, and manager orders", async () => {
    const server = app.getHttpServer();

    await request(server).get("/api/v1/cart").expect(401);
    await request(server).get("/api/v1/orders").expect(401);
    await request(server).get("/api/v1/admin/orders").expect(401);
    await request(server).get("/api/v1/manager/orders").expect(401);

    await request(server)
      .get("/api/v1/admin/orders")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .expect(403);
    await request(server)
      .get("/api/v1/admin/orders")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);
    await request(server)
      .get("/api/v1/manager/orders")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .expect(403);
    await request(server)
      .get("/api/v1/cart")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);
  });

  it("runs complete cart -> checkout -> ownership -> cancellation -> admin/manager lifecycle flow", async () => {
    const server = app.getHttpServer();

    // Empty cart works cleanly; empty checkout fails 400
    const emptyCart = await request(server)
      .get("/api/v1/cart")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .expect(200);
    expect(emptyCart.body.items).toEqual([]);

    await request(server)
      .post("/api/v1/orders/checkout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .send({
        address: { address: "Flat 4B, Green Park, Sector 12", contact: "+919876543210" },
      })
      .expect(400);

    // Create category, product, and add-on via Admin
    await request(server)
      .post("/api/v1/admin/categories")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ name: "Burger & Sandwich", legacySlugs: ["burgers"] })
      .expect(201);

    await request(server)
      .post("/api/v1/admin/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Double Smash Melt",
        categoryId: "burger-and-sandwich",
        description: "Two seared patties",
        price: 299,
        prepMinutes: 18,
      })
      .expect(201);

    const group = await request(server)
      .post("/api/v1/admin/products/double-smash-melt/addons/groups")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ name: "Extras", required: false, minSelections: 0, maxSelections: 2 })
      .expect(201);

    const opt = await request(server)
      .post(`/api/v1/admin/addons/groups/${group.body._id}/options`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ name: "Extra Cheddar", shortName: "Cheddar", price: 45 })
      .expect(201);

    // Reject client-supplied mass-assignment / price manipulation fields
    await request(server)
      .post("/api/v1/cart/items")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .send({ productId: "double-smash-melt", quantity: 1, price: 1 })
      .expect(400);

    // Add item + add-on to cart
    const cartAdded = await request(server)
      .post("/api/v1/cart/items")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .send({ productId: "double-smash-melt", addOnIds: [opt.body.id], quantity: 2 })
      .expect(200);
    expect(cartAdded.body.quote).toMatchObject({
      itemsSubtotalPaise: 59800,
      addOnsSubtotalPaise: 9000,
      subtotalPaise: 68800,
      taxTotalPaise: 3440,
      totalPaise: 72240,
    });

    // Update quantity cleanly
    const lineId = cartAdded.body.items[0].lineId;
    const cartUpdated = await request(server)
      .patch(`/api/v1/cart/items/${encodeURIComponent(lineId)}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .send({ quantity: 1 })
      .expect(200);
    expect(cartUpdated.body.quote.subtotalPaise).toBe(34400);

    // Checkout creates PENDING_PAYMENT order with Idempotency-Key
    const checkoutRes = await request(server)
      .post("/api/v1/orders/checkout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .set("Idempotency-Key", "checkout-req-1")
      .send({
        address: {
          address: "Flat 4B, Green Park, Sector 12",
          landmark: "Opposite Park Gate",
          contact: "9876543210",
          latitude: 28.5355,
          longitude: 77.391,
          deliveryInstructions: "Leave at gate",
        },
        orderNotes: "No pickles",
      })
      .expect(201);

    expect(checkoutRes.body.status).toBe(OrderLifecycleStatus.PENDING_PAYMENT);
    expect(checkoutRes.body.paymentStatus).toBe(OrderPaymentStatus.PENDING);
    expect(checkoutRes.body.totalPaise).toBe(36120); // 344 + 5% = 361.20

    // Duplicate Idempotency-Key returns same order without creating a second one
    const duplicateCheckout = await request(server)
      .post("/api/v1/orders/checkout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .set("Idempotency-Key", "checkout-req-1")
      .send({
        address: {
          address: "Flat 4B, Green Park, Sector 12",
          contact: "9876543210",
        },
      })
      .expect(201);
    expect(duplicateCheckout.body.orderNumber).toBe(checkoutRes.body.orderNumber);
    expect(orderModel.items).toHaveLength(1);

    // Customer B cannot read or cancel Customer A's order
    await request(server)
      .get(`/api/v1/orders/${checkoutRes.body.orderNumber}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerBCookie])
      .expect(404);
    await request(server)
      .post(`/api/v1/orders/${checkoutRes.body.orderNumber}/cancel`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerBCookie])
      .send({})
      .expect(404);

    // Customer A can read current & detail order
    const currentOrder = await request(server)
      .get("/api/v1/orders/current")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .expect(200);
    expect(currentOrder.body.orderNumber).toBe(checkoutRes.body.orderNumber);

    // Admin & Manager cannot transition PENDING_PAYMENT straight to PREPARING without verified payment
    await request(server)
      .patch(`/api/v1/manager/orders/${checkoutRes.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ status: OrderLifecycleStatus.PREPARING })
      .expect(400);

    // Manager cannot cancel orders or book delivery
    await request(server)
      .patch(`/api/v1/manager/orders/${checkoutRes.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ status: OrderLifecycleStatus.CANCELLED })
      .expect(400);

    // Customer A cancels order before preparation starts -> succeeds cleanly
    const cancelled = await request(server)
      .post(`/api/v1/orders/${checkoutRes.body.orderNumber}/cancel`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .send({ reason: "Changed my mind" })
      .expect(200);
    expect(cancelled.body.status).toBe(OrderLifecycleStatus.CANCELLED);
    expect(cancelled.body.paymentStatus).toBe(OrderPaymentStatus.PENDING);

    // Second order simulating confirmed post-Phase-5.5 kitchen lifecycle & manual delivery
    const secondCheckout = await request(server)
      .post("/api/v1/orders/checkout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .set("Idempotency-Key", "checkout-req-2")
      .send({
        address: {
          address: "Flat 4B, Green Park, Sector 12",
          contact: "9876543210",
        },
      })
      .expect(201);

    orderModel.items[1]!.status = OrderLifecycleStatus.PENDING_ACCEPTANCE;
    orderModel.items[1]!.paymentStatus = OrderPaymentStatus.PAID;

    // Cannot skip acceptance (PENDING_ACCEPTANCE -> PREPARING/READY/COMPLETED)
    await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ status: OrderLifecycleStatus.PREPARING })
      .expect(400);
    await request(server)
      .patch(`/api/v1/admin/orders/${secondCheckout.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ status: OrderLifecycleStatus.READY })
      .expect(400);

    // Manager CANNOT reject an order in Stage 1 (existing RBAC preserved)
    await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ status: OrderLifecycleStatus.REJECTED, reason: "Out of stock" })
      .expect(400);

    // Authorized Manager extends prep time in Stage 1 then accepts order -> CONFIRMED (stays Accepted)
    await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/prep-time`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ addMinutes: 2 })
      .expect(200);

    const acceptedRes = await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ status: OrderLifecycleStatus.CONFIRMED })
      .expect(200);
    expect(acceptedRes.body.status).toBe(OrderLifecycleStatus.CONFIRMED);

    // Duplicate Accept click from Admin fails invalid transition (400)
    await request(server)
      .patch(`/api/v1/admin/orders/${secondCheckout.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ status: OrderLifecycleStatus.CONFIRMED })
      .expect(400);

    // Admin records manual delivery partner dispatch after acceptance
    const dispatched = await request(server)
      .patch(`/api/v1/admin/orders/${secondCheckout.body.orderNumber}/delivery`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ booked: true, partnerLabel: "External Courier", trackingReference: "TRK-77" })
      .expect(200);
    expect(dispatched.body.manualDispatch.booked).toBe(true);

    // Manager advances CONFIRMED -> PREPARING -> READY -> COMPLETED and cannot skip stages
    await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ status: OrderLifecycleStatus.COMPLETED })
      .expect(400);

    const preparingRes = await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ status: OrderLifecycleStatus.PREPARING })
      .expect(200);
    expect(preparingRes.body.preparingAt).toEqual(expect.any(String));
    expect(preparingRes.body.estimatedReadyAt).toEqual(expect.any(String));
    expect(preparingRes.body.serverTime).toEqual(expect.any(String));
    const initialDeadlineMs = Date.parse(preparingRes.body.estimatedReadyAt as string);
    expect(initialDeadlineMs).toBe(
      Date.parse(preparingRes.body.preparingAt as string) +
        ((preparingRes.body.prepMinutes as number) + 2) * 60_000,
    );

    // Customer cannot inject estimatedReadyAt on checkout or call staff prep-time endpoints
    await request(server)
      .post("/api/v1/orders/checkout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .send({
        address: { address: "Flat 4B, Green Park, Sector 12", contact: "9876543210" },
        estimatedReadyAt: new Date(Date.now() + 60_000).toISOString(),
      })
      .expect(400);
    await request(server)
      .patch(`/api/v1/admin/orders/${secondCheckout.body.orderNumber}/prep-time`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .send({ addMinutes: 5 })
      .expect(403);
    await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/prep-time`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .send({ addMinutes: 5 })
      .expect(403);

    // Customer cancellation blocked once preparation has started (409)
    await request(server)
      .post(`/api/v1/orders/${secondCheckout.body.orderNumber}/cancel`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerACookie])
      .send({})
      .expect(409);

    const extendedRes = await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/prep-time`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ addMinutes: 5 })
      .expect(200);
    expect(extendedRes.body.prepExtensionMinutes).toBe(7);
    expect(Date.parse(extendedRes.body.estimatedReadyAt as string)).toBe(
      initialDeadlineMs + 5 * 60_000,
    );

    const readyRes = await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ status: OrderLifecycleStatus.READY })
      .expect(200);
    expect(readyRes.body.readyAt).toEqual(expect.any(String));

    const completed = await request(server)
      .patch(`/api/v1/manager/orders/${secondCheckout.body.orderNumber}/status`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ status: OrderLifecycleStatus.COMPLETED })
      .expect(200);
    expect(completed.body.status).toBe(OrderLifecycleStatus.COMPLETED);
  });
});
