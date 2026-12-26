import { INestApplication } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import { Types } from "mongoose";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { OtpChallenge } from "../src/auth/schemas/otp-challenge.schema";
import { RefreshSession } from "../src/auth/schemas/refresh-session.schema";
import { PasswordService } from "../src/auth/services/password.service";
import { Cart } from "../src/cart/schemas/cart.schema";
import { DEFAULT_ROLE_PERMISSIONS } from "../src/common/enums/permission.enum";
import { AccountStatus, Role } from "../src/common/enums/role.enum";
import { EMAIL_PROVIDER_TOKEN, EmailProvider } from "../src/email/email-provider.interface";
import { InAppNotification } from "../src/notifications/schemas/in-app-notification.schema";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../src/orders/enums/order.enum";
import { Order } from "../src/orders/schemas/order.schema";
import {
  AccountDeletionRequest,
  CustomerAuditLog,
} from "../src/users/schemas/account-deletion.schema";
import { User } from "../src/users/schemas/user.schema";
import { UsersService } from "../src/users/users.service";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("Customer Management & Account Deletion Workflow (e2e)", () => {
  const originalEnv = { ...process.env };
  let app: INestApplication;
  let userModel: InMemoryModel;
  let otpModel: InMemoryModel;
  let sessionModel: InMemoryModel;
  let cartModel: InMemoryModel;
  let orderModel: InMemoryModel;
  let requestModel: InMemoryModel;
  let auditLogModel: InMemoryModel;
  let notifModel: InMemoryModel;
  let sentEmails: Array<{ toEmail: string; code: string }>;

  let adminCookie: string;
  let managerCookie: string;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      MONGODB_URI: "",
      FRONTEND_URL: "http://localhost:5173",
      CUSTOMER_APP_URL: "http://localhost:5173",
      ADMIN_APP_URL: "http://localhost:5173",
      JWT_ACCESS_SECRET: "x".repeat(64),
      JWT_REFRESH_SECRET: "y".repeat(64),
      JWT_ACCESS_TTL: "15m",
      JWT_REFRESH_TTL: "7d",
      COOKIE_SECURE: "false",
      COOKIE_SAME_SITE: "lax",
    };

    userModel = new InMemoryModel(["email", "phone"]);
    otpModel = new InMemoryModel();
    sessionModel = new InMemoryModel(["sessionId"]);
    cartModel = new InMemoryModel(["customerId"]);
    orderModel = new InMemoryModel(["orderNumber"]);
    requestModel = new InMemoryModel();
    auditLogModel = new InMemoryModel();
    notifModel = new InMemoryModel(["dedupeKey"]);
    sentEmails = [];

    const mockEmailProvider: EmailProvider = {
      isConfigured: () => true,
      sendTransactionalEmail: async (payload) => {
        const match = /(\d{6})/.exec(`${payload.textContent ?? ""} ${payload.htmlContent ?? ""}`);
        if (match?.[1]) {
          sentEmails.push({ toEmail: payload.toEmail, code: match[1] });
        }
      },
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
      .overrideProvider(getModelToken(Cart.name))
      .useValue(cartModel)
      .overrideProvider(getModelToken(Order.name))
      .useValue(orderModel)
      .overrideProvider(getModelToken(AccountDeletionRequest.name))
      .useValue(requestModel)
      .overrideProvider(getModelToken(CustomerAuditLog.name))
      .useValue(auditLogModel)
      .overrideProvider(getModelToken(InAppNotification.name))
      .useValue(notifModel)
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
  });

  afterEach(async () => {
    if (app) await app.close();
    process.env = { ...originalEnv };
  });

  async function registerAndLoginCustomer(email: string, phone: string, password: string) {
    const server = app.getHttpServer();
    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({ name: "QA Customer", email, phone, password, confirmPassword: password })
      .expect(201);
    const code = sentEmails.filter((e) => e.toEmail === email.toLowerCase()).pop()!.code;
    const verifyRes = await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email, code })
      .expect(200);
    const access = extractCookie(verifyRes.headers["set-cookie"], "hom_access");
    const refresh = extractCookie(verifyRes.headers["set-cookie"], "hom_refresh");
    return {
      userId: verifyRes.body.id as string,
      accessCookie: `hom_access=${access}`,
      refreshCookie: `hom_refresh=${refresh}`,
    };
  }

  it("executes full request -> RBAC check -> approve -> delete -> revoke sessions -> anonymize orders -> re-register same email/mobile", async () => {
    const server = app.getHttpServer();
    const first = await registerAndLoginCustomer(
      "qa.del@example.in",
      "+919811112222",
      "OldPass123!",
    );

    // Seed an order for this customer to verify financial preservation + PII anonymization
    await orderModel.create({
      orderNumber: "HOM-AUDIT-99",
      customerId: new Types.ObjectId(first.userId),
      customer: { name: "QA Customer", email: "qa.del@example.in", phone: "+919811112222" },
      delivery: {
        address: "12 Secret Lane, Prayagraj",
        landmark: "Red Gate",
        contact: "+919811112222",
      },
      totalPaise: 42000,
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      razorpayPaymentId: "pay_keep_99",
    });

    // Submit deletion request -> pending (not deleted yet, duplicate blocked)
    const reqRes = await request(server)
      .post("/api/v1/auth/account/delete-request")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [first.accessCookie])
      .send({ reason: "No longer needed" })
      .expect(200);
    expect(reqRes.body.request.status).toBe("PENDING");
    expect(reqRes.body.message).toMatch(/after Admin approval/i);
    const requestId = reqRes.body.request.id as string;

    await request(server)
      .post("/api/v1/auth/account/delete-request")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [first.accessCookie])
      .send({})
      .expect(409);

    // RBAC: Manager and Customer blocked from Admin deletion endpoints
    await request(server)
      .get("/api/v1/admin/customers/deletion-requests")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);
    await request(server)
      .post(`/api/v1/admin/customers/deletion-requests/${requestId}/approve`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);
    await request(server)
      .post(`/api/v1/admin/customers/deletion-requests/${requestId}/reject`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);
    await request(server)
      .delete(`/api/v1/admin/customers/${first.userId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);
    await request(server)
      .post(`/api/v1/admin/customers/deletion-requests/${requestId}/approve`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [first.accessCookie])
      .expect(403);

    // Admin sees pending request
    const listReq = await request(server)
      .get("/api/v1/admin/customers/deletion-requests")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(listReq.body.pendingCount).toBe(1);
    expect(listReq.body.items[0].customerEmail).toBe("qa.del@example.in");

    // Admin approves -> deletes identity & releases email/mobile
    const approveRes = await request(server)
      .post(`/api/v1/admin/customers/deletion-requests/${requestId}/approve`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(approveRes.body.request.status).toBe("COMPLETED");

    // Customer disappears from Admin customers list
    const custList = await request(server)
      .get("/api/v1/admin/customers")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(custList.body.items).toHaveLength(0);

    // Old access and refresh sessions no longer work
    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [first.accessCookie])
      .expect(401);
    await request(server)
      .post("/api/v1/auth/refresh")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [first.refreshCookie])
      .expect(401);

    // Historical order preserved & anonymized
    const storedOrder = orderModel.items[0] as unknown as {
      totalPaise: number;
      razorpayPaymentId: string;
      customer: { name: string; email: string; phone: string };
    };
    expect(storedOrder.totalPaise).toBe(42000);
    expect(storedOrder.razorpayPaymentId).toBe("pay_keep_99");
    expect(storedOrder.customer.name).toBe("Deleted Customer");
    expect(storedOrder.customer.email).toBe("");

    // Re-register with the exact SAME email & mobile number -> brand-new user ID!
    const second = await registerAndLoginCustomer(
      "qa.del@example.in",
      "+919811112222",
      "NewPass456!",
    );
    expect(second.userId).not.toBe(first.userId);

    // Old password cannot log into the new account
    await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "qa.del@example.in", password: "OldPass123!" })
      .expect(401);

    // Old session still rejected
    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [first.accessCookie])
      .expect(401);

    // Direct Admin delete works cleanly too
    await request(server)
      .delete(`/api/v1/admin/customers/${second.userId}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    const afterDirect = await request(server)
      .get("/api/v1/admin/customers")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(afterDirect.body.items).toHaveLength(0);

    // Audit trail captures request, approve, complete, and direct delete
    expect(auditLogModel.items.map((l) => l.action)).toEqual([
      "DELETION_REQUESTED",
      "DELETION_APPROVED",
      "DELETION_COMPLETED",
      "DIRECT_DELETED",
    ]);
  });

  it("handles rejection without deleting the customer and blocks staff account deletion", async () => {
    const server = app.getHttpServer();
    const cust = await registerAndLoginCustomer(
      "qa.rej@example.in",
      "+919833334444",
      "CustPass123!",
    );

    const reqRes = await request(server)
      .post("/api/v1/auth/account/delete-request")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [cust.accessCookie])
      .send({})
      .expect(200);
    const requestId = reqRes.body.request.id as string;

    await request(server)
      .post(`/api/v1/admin/customers/deletion-requests/${requestId}/reject`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ reason: "Pending verification" })
      .expect(200);

    // Customer remains active and can still access /auth/me
    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [cust.accessCookie])
      .expect(200);

    // Staff account cannot be deleted via customer deletion endpoint
    const managerUser = userModel.items.find((u) => u.role === Role.MANAGER)!;
    await request(server)
      .delete(`/api/v1/admin/customers/${String(managerUser._id)}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(403);
    expect(
      userModel.items.some(
        (u) => u.email === "manager@houseofmunch.in" && u.status === AccountStatus.ACTIVE,
      ),
    ).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER].length).toBeGreaterThan(0);
  });
});
