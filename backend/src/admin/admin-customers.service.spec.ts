import { NotFoundException } from "@nestjs/common";
import { Types } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { AccountStatus, Role } from "../common/enums/role.enum";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import { AdminCustomersService } from "./admin-customers.service";

describe("AdminCustomersService", () => {
  let userModel: InMemoryModel;
  let orderModel: InMemoryModel;
  let sessionService: { revokeAllUserSessions: jest.Mock };
  let ordersService: { listCustomerOrders: jest.Mock };
  let service: AdminCustomersService;

  beforeEach(() => {
    userModel = new InMemoryModel(["email", "phone"]);
    orderModel = new InMemoryModel(["orderNumber"]);
    sessionService = { revokeAllUserSessions: jest.fn().mockResolvedValue(undefined) };
    ordersService = {
      listCustomerOrders: jest.fn().mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      }),
    };

    const mockUsersService = {
      listCustomers: async (status?: AccountStatus) => {
        const docs = await userModel.find({ role: Role.CUSTOMER }).sort({ createdAt: -1 }).exec();
        const arr = Array.isArray(docs) ? docs : [];
        return status ? arr.filter((d) => d.status === status) : arr;
      },
      findCustomerById: async (id: string) => {
        const doc = await userModel.findOne({ _id: id, role: Role.CUSTOMER }).exec();
        return Array.isArray(doc) ? null : doc;
      },
      setAccountStatus: async (id: string, status: AccountStatus) =>
        userModel.findByIdAndUpdate(id, { $set: { status } }, { new: true }).exec(),
    };

    service = new AdminCustomersService(
      mockUsersService as never,
      sessionService as never,
      ordersService as never,
      orderModel as never,
    );
  });

  it("paginates and searches customers with paid-only spending and excludes staff", async () => {
    const cust1 = await userModel.create({
      name: "Priya Nair",
      email: "priya@example.com",
      phone: "+919800000001",
      passwordHash: "secret_hash_must_never_leak",
      role: Role.CUSTOMER,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });
    await userModel.create({
      name: "Admin Owner",
      email: "admin@houseofmunch.in",
      passwordHash: "secret_admin_hash",
      role: Role.ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });

    // Valid paid order counts toward spending
    await orderModel.create({
      orderNumber: "HOM-201",
      customerId: new Types.ObjectId(String(cust1._id)),
      totalPaise: 52500,
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
    });
    // Failed / cancelled orders do not count toward spending
    await orderModel.create({
      orderNumber: "HOM-202",
      customerId: new Types.ObjectId(String(cust1._id)),
      totalPaise: 99900,
      status: OrderLifecycleStatus.PENDING_PAYMENT,
      paymentStatus: OrderPaymentStatus.FAILED,
    });

    const listRes = await service.listCustomers({ search: "priya", page: 1, limit: 10 });
    expect(listRes.total).toBe(1);
    expect(listRes.items[0]).toEqual(
      expect.objectContaining({
        id: String(cust1._id),
        name: "Priya Nair",
        ordersCount: 2,
        paidOrdersCount: 1,
        totalSpendPaise: 52500,
        totalSpend: 525,
      }),
    );
    expect((listRes.items[0] as unknown as Record<string, unknown>).passwordHash).toBeUndefined();
  });

  it("blocks access to non-customer IDs and revokes sessions when disabling a customer", async () => {
    const admin = await userModel.create({
      name: "Admin Owner",
      email: "admin@houseofmunch.in",
      role: Role.ADMIN,
      status: AccountStatus.ACTIVE,
    });
    const cust = await userModel.create({
      name: "Rohan",
      email: "rohan@example.com",
      role: Role.CUSTOMER,
      status: AccountStatus.ACTIVE,
    });

    await expect(service.getCustomerDetail(String(admin._id))).rejects.toThrow(NotFoundException);

    const updated = await service.updateCustomerStatus(
      String(cust._id),
      { status: AccountStatus.DISABLED, reason: "Abuse" },
      { id: "admin-1", name: "Owner", role: Role.ADMIN, permissions: [], sessionId: "s1" },
    );

    expect(updated.status).toBe(AccountStatus.DISABLED);
    expect(sessionService.revokeAllUserSessions).toHaveBeenCalledWith(
      String(cust._id),
      "CUSTOMER_DISABLED_BY_ADMIN",
    );
  });
});
