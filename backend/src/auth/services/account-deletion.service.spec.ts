import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { Model, Types } from "mongoose";
import { InMemoryModel } from "../../../test/helpers/in-memory-auth-models";
import { CartDocument } from "../../cart/schemas/cart.schema";
import { AccountStatus, Role } from "../../common/enums/role.enum";
import { InAppNotificationDocument } from "../../notifications/schemas/in-app-notification.schema";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../../orders/enums/order.enum";
import { OrderDocument } from "../../orders/schemas/order.schema";
import {
  AccountDeletionRequestDocument,
  CustomerAuditLogDocument,
} from "../../users/schemas/account-deletion.schema";
import { UserDocument } from "../../users/schemas/user.schema";
import { UsersService } from "../../users/users.service";
import { AuthenticatedUser } from "../decorators/auth.decorators";
import { OtpChallengeDocument } from "../schemas/otp-challenge.schema";
import { RefreshSessionDocument } from "../schemas/refresh-session.schema";
import { AccountDeletionService } from "./account-deletion.service";
import { AuthTokenService } from "./auth-token.service";
import { SessionService } from "./session.service";

describe("AccountDeletionService (Unit)", () => {
  let userModel: InMemoryModel;
  let sessionModel: InMemoryModel;
  let requestModel: InMemoryModel;
  let auditLogModel: InMemoryModel;
  let orderModel: InMemoryModel;
  let cartModel: InMemoryModel;
  let otpModel: InMemoryModel;
  let notifModel: InMemoryModel;

  let usersService: UsersService;
  let sessionService: SessionService;
  let deletionService: AccountDeletionService;

  const adminActor: AuthenticatedUser = {
    id: new Types.ObjectId().toHexString(),
    name: "Owner Admin",
    role: Role.ADMIN,
    permissions: [],
    sessionId: "sid-admin",
  };
  const managerActor: AuthenticatedUser = {
    id: new Types.ObjectId().toHexString(),
    name: "Kitchen Manager",
    role: Role.MANAGER,
    permissions: [],
    sessionId: "sid-mgr",
  };

  async function seedCustomer(overrides: Record<string, unknown> = {}) {
    return userModel.create({
      name: "Temp Customer",
      email: "temp@example.in",
      phone: "+919800000001",
      passwordHash: "hashed-pw",
      role: Role.CUSTOMER,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
      savedAddresses: [
        {
          id: "addr_1",
          label: "Home",
          address: "262 Buxi Bazaar",
          landmark: "Gate 1",
          contact: "+919800000001",
          isDefault: true,
          updatedAt: new Date(),
        },
      ],
      ...overrides,
    });
  }

  beforeEach(() => {
    userModel = new InMemoryModel(["email", "phone"]);
    sessionModel = new InMemoryModel(["sessionId"]);
    requestModel = new InMemoryModel();
    auditLogModel = new InMemoryModel();
    orderModel = new InMemoryModel(["orderNumber"]);
    cartModel = new InMemoryModel(["customerId"]);
    otpModel = new InMemoryModel();
    notifModel = new InMemoryModel(["dedupeKey"]);

    const configService = {
      get: (key: string) => {
        if (key === "auth.jwtAccessSecret") return "a".repeat(64);
        if (key === "auth.jwtRefreshSecret") return "b".repeat(64);
        if (key === "auth.jwtAccessTtl") return "15m";
        if (key === "auth.jwtRefreshTtl") return "7d";
        return undefined;
      },
    } as unknown as ConfigService;

    usersService = new UsersService(userModel as unknown as Model<UserDocument>);
    const tokenService = new AuthTokenService(new JwtService({}), configService);
    sessionService = new SessionService(
      sessionModel as unknown as Model<RefreshSessionDocument>,
      tokenService,
      usersService,
    );
    deletionService = new AccountDeletionService(
      usersService,
      sessionService,
      requestModel as unknown as Model<AccountDeletionRequestDocument>,
      auditLogModel as unknown as Model<CustomerAuditLogDocument>,
      orderModel as unknown as Model<OrderDocument>,
      cartModel as unknown as Model<CartDocument>,
      otpModel as unknown as Model<OtpChallengeDocument>,
      notifModel as unknown as Model<InAppNotificationDocument>,
    );
  });

  it("submits persistent PENDING request without disabling customer, blocks duplicate pending requests, and notifies Admin", async () => {
    const cust = await seedCustomer();
    const custId = String(cust._id);

    const res = await deletionService.submitDeletionRequest(custId, "Switching account");
    expect(res.request.status).toBe("PENDING");
    expect(res.request.customerEmail).toBe("temp@example.in");
    expect(res.message).toMatch(/after Admin approval/i);

    // Account stays ACTIVE until Admin approves
    const stored = await usersService.findById(custId);
    expect(stored?.status).toBe(AccountStatus.ACTIVE);

    // Duplicate pending blocked
    await expect(deletionService.submitDeletionRequest(custId)).rejects.toThrow(ConflictException);

    // Audit & Admin notification recorded
    expect(auditLogModel.items.map((l) => l.action)).toEqual(["DELETION_REQUESTED"]);
    expect(notifModel.items[0]?.targetRole).toBe(Role.ADMIN);
  });

  it("approves request, permanently removes customer, revokes sessions, anonymizes order PII while keeping payment records, and frees email/mobile", async () => {
    const cust = await seedCustomer();
    const custId = String(cust._id);

    // Seed session, cart, otp, notification, and order
    await sessionModel.create({
      sessionId: "sess-1",
      familyId: "fam-1",
      userId: new Types.ObjectId(custId),
      role: Role.CUSTOMER,
      tokenHash: "hash1",
      expiresAt: new Date(Date.now() + 3_600_000),
      revokedAt: null,
      revokedReason: null,
      replacedBySessionId: null,
    });
    await cartModel.create({ customerId: new Types.ObjectId(custId), items: [], revision: 1 });
    await otpModel.create({
      email: "temp@example.in",
      purpose: "EMAIL_VERIFY",
      codeHash: "h",
      salt: "s",
      expiresAt: new Date(Date.now() + 60_000),
      resendAvailableAt: new Date(),
      attempts: 0,
      maxAttempts: 5,
      invalidated: false,
      consumedAt: null,
    });
    await notifModel.create({
      dedupeKey: `cust-notif-${custId}`,
      targetRole: Role.CUSTOMER,
      targetUserId: custId,
      category: "Orders",
      eventType: "PAYMENT_CONFIRMED",
      title: "Paid",
      description: "Order paid",
      actionable: false,
      readByUserIds: [],
    });
    const order = await orderModel.create({
      orderNumber: "HOM-FIN101",
      customerId: new Types.ObjectId(custId),
      customer: { name: "Temp Customer", email: "temp@example.in", phone: "+919800000001" },
      delivery: {
        address: "262 Buxi Bazaar, Prayagraj",
        landmark: "Near Park",
        contact: "+919800000001",
        latitude: 25.43,
        longitude: 81.84,
      },
      totalPaise: 57435,
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      razorpayOrderId: "order_rzp_1",
      razorpayPaymentId: "pay_rzp_1",
      razorpayRefundId: "rfnd_rzp_1",
    });

    const { request } = await deletionService.submitDeletionRequest(custId);
    const approved = await deletionService.approveDeletionRequest(request.id, adminActor);
    expect(approved.alreadyCompleted).toBe(false);
    expect(approved.request.status).toBe("COMPLETED");

    // Repeated approval is idempotent
    const repeated = await deletionService.approveDeletionRequest(request.id, adminActor);
    expect(repeated.alreadyCompleted).toBe(true);

    // User, sessions, cart, OTP, and customer notifications deleted
    expect(await usersService.findById(custId)).toBeNull();
    expect(sessionModel.items).toHaveLength(0);
    expect(cartModel.items).toHaveLength(0);
    expect(otpModel.items).toHaveLength(0);
    expect(notifModel.items.filter((n) => n.targetRole === Role.CUSTOMER)).toHaveLength(0);

    // Retained order has financial records preserved and PII anonymized
    const storedOrder = orderModel.items.find((o) => o._id === order._id) as unknown as {
      totalPaise: number;
      razorpayPaymentId: string;
      razorpayRefundId: string;
      paymentStatus: string;
      customer: { name: string; email: string; phone: string };
      delivery: { address: string; contact: string; latitude?: number };
    };
    expect(storedOrder.totalPaise).toBe(57435);
    expect(storedOrder.razorpayPaymentId).toBe("pay_rzp_1");
    expect(storedOrder.razorpayRefundId).toBe("rfnd_rzp_1");
    expect(storedOrder.paymentStatus).toBe(OrderPaymentStatus.PAID);
    expect(storedOrder.customer).toEqual({ name: "Deleted Customer", email: "", phone: "" });
    expect(storedOrder.delivery.address).toBe("[Removed upon account deletion]");
    expect(storedOrder.delivery.contact).toBe("");
    expect(storedOrder.delivery.latitude).toBeUndefined();

    // Email & phone are genuinely reusable with a NEW user ID
    const reRegistered = await usersService.registerOrRefreshPendingCustomer({
      name: "Temp Customer Reborn",
      email: "temp@example.in",
      phone: "+919800000001",
      passwordHash: "brand-new-hash",
    });
    expect(String(reRegistered._id)).not.toBe(custId);

    // Audit trail includes REQUESTED, APPROVED, COMPLETED
    expect(auditLogModel.items.map((l) => l.action)).toEqual([
      "DELETION_REQUESTED",
      "DELETION_APPROVED",
      "DELETION_COMPLETED",
    ]);
  });

  it("never marks request COMPLETED when deletion fails partway through", async () => {
    const cust = await seedCustomer();
    const { request } = await deletionService.submitDeletionRequest(String(cust._id));

    jest
      .spyOn(usersService, "deleteCustomerById")
      .mockRejectedValueOnce(new Error("DB write error"));
    await expect(deletionService.approveDeletionRequest(request.id, adminActor)).rejects.toThrow(
      "DB write error",
    );

    const storedReq = requestModel.items.find((r) => r._id === request.id);
    expect(storedReq?.status).toBe("APPROVED");
    expect(storedReq?.failureReason).toBe("DB write error");
    expect(auditLogModel.items.some((l) => l.action === "DELETION_FAILED")).toBe(true);
  });

  it("rejects request without deleting customer, enforces RBAC, and blocks staff/self deletion", async () => {
    const cust = await seedCustomer();
    const custId = String(cust._id);
    const staffAdmin = await userModel.create({
      name: "Admin Two",
      email: "adm2@houseofmunch.in",
      role: Role.ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
    });
    const manager = await userModel.create({
      name: "Manager One",
      email: "mgr1@houseofmunch.in",
      role: Role.MANAGER,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
    });

    const { request } = await deletionService.submitDeletionRequest(custId);
    await expect(deletionService.approveDeletionRequest(request.id, managerActor)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(deletionService.rejectDeletionRequest(request.id, managerActor)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(deletionService.directDeleteCustomer(custId, managerActor)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      deletionService.directDeleteCustomer(String(staffAdmin._id), adminActor),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      deletionService.directDeleteCustomer(String(manager._id), adminActor),
    ).rejects.toThrow(ForbiddenException);
    await expect(deletionService.directDeleteCustomer("bad-id", adminActor)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      deletionService.directDeleteCustomer(new Types.ObjectId().toHexString(), adminActor),
    ).rejects.toThrow(NotFoundException);

    // Reject preserves customer and allows a new request later
    const rejected = await deletionService.rejectDeletionRequest(
      request.id,
      adminActor,
      "Open order verification",
    );
    expect(rejected.status).toBe("REJECTED");
    expect(await usersService.findById(custId)).not.toBeNull();
    expect(notifModel.items.some((n) => n.eventType === "ACCOUNT_DELETION_REJECTED")).toBe(true);

    // New request allowed after rejection
    const second = await deletionService.submitDeletionRequest(custId);
    expect(second.request.status).toBe("PENDING");
  });
});
