import { INestApplication } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import { Types } from "mongoose";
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
import { OrderAuditLog } from "../src/orders/schemas/order-audit-log.schema";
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

describe("Admin Orders Delete / Archive & Restore (e2e)", () => {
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
  let orderAuditLogModel: InMemoryModel;

  let adminCookie: string;
  let managerCookie: string;
  let customerCookie: string;
  let customerId: string;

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
    orderAuditLogModel = new InMemoryModel();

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
      .overrideProvider(getModelToken(OrderAuditLog.name))
      .useValue(orderAuditLogModel)
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const usersService = app.get(UsersService);
    const passwordService = app.get(PasswordService);

    await usersService.createStaffAccount({
      name: "Owner Admin",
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
    const cust = await userModel.create({
      name: "Customer Test",
      email: "customertest@example.in",
      phone: "+919876543210",
      passwordHash: await passwordService.hash("CustomerPass123!"),
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });
    customerId = String(cust._id);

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

    const custLogin = await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "customertest@example.in", password: "CustomerPass123!" })
      .expect(200);
    customerCookie = `hom_access=${extractCookie(custLogin.headers["set-cookie"], "hom_access")}`;
  });

  afterEach(async () => {
    if (app) await app.close();
    process.env = { ...originalEnv };
  });

  async function seedOrders() {
    const target = await orderModel.create({
      orderNumber: "HOM-DEL100",
      customerId: new Types.ObjectId(customerId),
      customer: { name: "Customer Test", email: "customertest@example.in", phone: "+919876543210" },
      delivery: {
        address: "262 Buxi Bazaar, Prayagraj",
        landmark: "Gate 1",
        contact: "+919876543210",
      },
      manualDispatch: { booked: false },
      items: [
        {
          productId: new Types.ObjectId().toHexString(),
          productSlug: "cheese-fries",
          name: "Cheese Loaded Fries",
          veg: true,
          quantity: 1,
          unitBasePricePaise: 17900,
          unitAddOnsPricePaise: 0,
          unitPricePaise: 17900,
          lineTotalPaise: 17900,
          unitPrice: 179,
          lineTotal: 179,
          note: "",
          addOns: [],
        },
      ],
      currency: "INR",
      itemsSubtotalPaise: 17900,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 17900,
      deliveryFeePaise: 0,
      taxTotalPaise: 895,
      totalPaise: 18795,
      itemsSubtotal: 179,
      addOnsSubtotal: 0,
      subtotal: 179,
      deliveryFee: 0,
      taxTotal: 8.95,
      total: 187.95,
      taxLines: [],
      orderNotes: "",
      prepMinutes: 20,
      prepExtensionMinutes: 0,
      status: OrderLifecycleStatus.REJECTED,
      paymentStatus: OrderPaymentStatus.REFUNDED,
      razorpayOrderId: "order_rzp_100",
      razorpayPaymentId: "pay_rzp_100",
      razorpayRefundId: "rfnd_rzp_100",
      refundAmountPaise: 18795,
      refundStatus: "processed",
      statusHistory: [
        {
          status: OrderLifecycleStatus.REJECTED,
          changedAt: new Date("2026-12-17T01:02:00.000Z"),
          actorId: "admin",
          actorRole: "ADMIN",
        },
      ],
      isArchived: false,
    });

    const keep = await orderModel.create({
      orderNumber: "HOM-KEEP200",
      customerId: new Types.ObjectId(customerId),
      customer: { name: "Customer Test", email: "customertest@example.in", phone: "+919876543210" },
      delivery: { address: "262 Buxi Bazaar, Prayagraj", landmark: "", contact: "+919876543210" },
      manualDispatch: { booked: false },
      items: [
        {
          productId: new Types.ObjectId().toHexString(),
          productSlug: "farmhouse-pizza",
          name: "Farmhouse Pizza",
          veg: true,
          quantity: 1,
          unitBasePricePaise: 45900,
          unitAddOnsPricePaise: 0,
          unitPricePaise: 45900,
          lineTotalPaise: 45900,
          unitPrice: 459,
          lineTotal: 459,
          note: "",
          addOns: [],
        },
      ],
      currency: "INR",
      itemsSubtotalPaise: 45900,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 45900,
      deliveryFeePaise: 0,
      taxTotalPaise: 2295,
      totalPaise: 48195,
      itemsSubtotal: 459,
      addOnsSubtotal: 0,
      subtotal: 459,
      deliveryFee: 0,
      taxTotal: 22.95,
      total: 481.95,
      taxLines: [],
      orderNotes: "",
      prepMinutes: 25,
      prepExtensionMinutes: 0,
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      statusHistory: [],
      isArchived: false,
    });

    return { target, keep };
  }

  it("enforces strict RBAC and ObjectId validation for archive and restore endpoints", async () => {
    const server = app.getHttpServer();
    const { target } = await seedOrders();
    const orderId = String(target._id);

    await request(server).delete(`/api/v1/admin/orders/${orderId}`).expect(401);
    await request(server).post(`/api/v1/admin/orders/${orderId}/restore`).expect(401);

    await request(server)
      .delete(`/api/v1/admin/orders/${orderId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);
    await request(server)
      .post(`/api/v1/admin/orders/${orderId}/restore`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);

    await request(server)
      .delete(`/api/v1/admin/orders/${orderId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerCookie])
      .expect(403);
    await request(server)
      .post(`/api/v1/admin/orders/${orderId}/restore`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerCookie])
      .expect(403);

    // Validation and 404
    await request(server)
      .delete("/api/v1/admin/orders/not-a-valid-object-id")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(400);
    await request(server)
      .delete(`/api/v1/admin/orders/${new Types.ObjectId().toHexString()}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(404);
  });

  it("archives, isolates from active/manager/dashboard views, preserves payments & customer history, and restores with audit logs", async () => {
    const server = app.getHttpServer();
    const { target } = await seedOrders();
    const orderId = String(target._id);

    // Archive order
    const archRes = await request(server)
      .delete(`/api/v1/admin/orders/${orderId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(archRes.body.archived).toBe(true);
    expect(archRes.body.alreadyArchived).toBe(false);
    expect(archRes.body.order.orderNumber).toBe("HOM-DEL100");
    expect(archRes.body.order.isArchived).toBe(true);

    // Repeated archive is idempotent
    const repeatRes = await request(server)
      .delete(`/api/v1/admin/orders/${orderId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(repeatRes.body.archived).toBe(true);
    expect(repeatRes.body.alreadyArchived).toBe(true);

    // Active Admin list excludes archived order; archived list includes it
    const activeList = await request(server)
      .get("/api/v1/admin/orders")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(activeList.body.items.map((o: { orderNumber: string }) => o.orderNumber)).toEqual([
      "HOM-KEEP200",
    ]);

    const archivedList = await request(server)
      .get("/api/v1/admin/orders?archived=true")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(archivedList.body.items.map((o: { orderNumber: string }) => o.orderNumber)).toEqual([
      "HOM-DEL100",
    ]);

    // Admin can still retrieve details of archived order
    const detailRes = await request(server)
      .get(`/api/v1/admin/orders/${orderId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(detailRes.body.razorpayPaymentId).toBe("pay_rzp_100");
    expect(detailRes.body.razorpayRefundId).toBe("rfnd_rzp_100");
    expect(detailRes.body.status).toBe(OrderLifecycleStatus.REJECTED);

    // Manager never sees archived orders even with ?archived=true, and cannot fetch by ID
    const mgrQueue = await request(server)
      .get("/api/v1/manager/orders?archived=true")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(200);
    expect(mgrQueue.body.items.map((o: { orderNumber: string }) => o.orderNumber)).toEqual([
      "HOM-KEEP200",
    ]);
    await request(server)
      .get(`/api/v1/manager/orders/${orderId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(404);

    // Dashboard counts exclude archived order
    const dashRes = await request(server)
      .get("/api/v1/admin/dashboard")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(dashRes.body.ordersSummary.totalOrders).toBe(1);
    expect(dashRes.body.ordersSummary.rejectedCount).toBe(0);

    // Customer history still preserves archived order & payment fields
    const custList = await request(server)
      .get("/api/v1/orders")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerCookie])
      .expect(200);
    expect(custList.body.items).toHaveLength(2);

    // Underlying MongoDB record remains intact
    expect(orderModel.items).toHaveLength(2);

    // Restore archived order
    const restoreRes = await request(server)
      .post(`/api/v1/admin/orders/${orderId}/restore`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(restoreRes.body.archived).toBe(false);
    expect(restoreRes.body.order.isArchived).toBe(false);

    // Restored order reappears in normal list & dashboard counts
    const restoredActiveList = await request(server)
      .get("/api/v1/admin/orders")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(restoredActiveList.body.items).toHaveLength(2);

    const dashAfter = await request(server)
      .get("/api/v1/admin/dashboard")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(dashAfter.body.ordersSummary.totalOrders).toBe(2);
    expect(dashAfter.body.ordersSummary.rejectedCount).toBe(1);

    // Audit log recorded for ARCHIVE and RESTORE
    expect(orderAuditLogModel.items.map((l) => l.action)).toEqual(["ARCHIVE", "RESTORE"]);
  });
});
