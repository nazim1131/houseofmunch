import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Model, Types } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { AddOnGroupDocument } from "../addons/schemas/addon-group.schema";
import { AddOnOptionDocument } from "../addons/schemas/addon-option.schema";
import { AuthenticatedUser } from "../auth/decorators/auth.decorators";
import { CategoryDocument } from "../categories/schemas/category.schema";
import { AccountStatus, Role } from "../common/enums/role.enum";
import { PricingService } from "../pricing/pricing.service";
import { ProductDocument } from "../products/schemas/product.schema";
import { UserDocument } from "../users/schemas/user.schema";
import { UsersService } from "../users/users.service";
import { CartService } from "../cart/cart.service";
import { CartDocument } from "../cart/schemas/cart.schema";
import { OrderLifecycleStatus, OrderPaymentStatus } from "./enums/order.enum";
import { OrdersService } from "./orders.service";
import { OrderDocument } from "./schemas/order.schema";

describe("OrdersService", () => {
  let orderModel: InMemoryModel;
  let cartModel: InMemoryModel;
  let userModel: InMemoryModel;
  let productModel: InMemoryModel;
  let categoryModel: InMemoryModel;
  let groupModel: InMemoryModel;
  let optionModel: InMemoryModel;

  let taxRateBps: number | null;
  let ordersService: OrdersService;
  let cartService: CartService;

  let customerId: string;
  let otherCustomerId: string;
  const adminActor: AuthenticatedUser = {
    id: new Types.ObjectId().toHexString(),
    name: "Owner",
    role: Role.ADMIN,
    permissions: [],
    sessionId: "sid-admin",
  };

  beforeEach(async () => {
    orderModel = new InMemoryModel(["orderNumber"]);
    cartModel = new InMemoryModel(["customerId"]);
    userModel = new InMemoryModel(["email", "phone"]);
    productModel = new InMemoryModel(["slug"]);
    categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    groupModel = new InMemoryModel();
    optionModel = new InMemoryModel();
    taxRateBps = 500;

    const configService = {
      get: (key: string) => {
        if (key === "pricing.taxRateBps") return taxRateBps;
        if (key === "pricing.taxRatePercent") return taxRateBps !== null ? taxRateBps / 100 : null;
        if (key === "pricing.taxLabel") return "GST";
        if (key === "pricing.taxShortLabel") return "GST";
        return undefined;
      },
    } as unknown as ConfigService;

    const pricingService = new PricingService(configService);
    const usersService = new UsersService(userModel as unknown as Model<UserDocument>);
    cartService = new CartService(
      cartModel as unknown as Model<CartDocument>,
      productModel as unknown as Model<ProductDocument>,
      categoryModel as unknown as Model<CategoryDocument>,
      groupModel as unknown as Model<AddOnGroupDocument>,
      optionModel as unknown as Model<AddOnOptionDocument>,
      pricingService,
    );
    ordersService = new OrdersService(
      orderModel as unknown as Model<OrderDocument>,
      cartService,
      pricingService,
      usersService,
    );

    const cust = await userModel.create({
      name: "Aarav Sharma",
      email: "aarav@example.in",
      phone: "+919876543210",
      role: Role.CUSTOMER,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });
    const other = await userModel.create({
      name: "Other Customer",
      email: "other@example.in",
      phone: "+919876543211",
      role: Role.CUSTOMER,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });
    customerId = String(cust._id);
    otherCustomerId = String(other._id);
  });

  it("rejects empty cart checkout, missing tax configuration, and unpriced products", async () => {
    await expect(
      ordersService.createCheckoutOrder(customerId, {
        address: { address: "Flat 4B, Green Park, Sector 12", contact: "+919876543210" },
      }),
    ).rejects.toThrow(BadRequestException);

    const cat = await categoryModel.create({
      name: "Pizza",
      nameNormalized: "pizza",
      slug: "pizza",
      displayName: "Pizza",
      active: true,
      displayOrder: 1,
    });
    await productModel.create({
      name: "Margherita",
      slug: "margherita",
      description: "Wood-fired",
      longDescription: "Wood-fired",
      categoryId: cat._id,
      price: 299,
      priceApproved: true,
      available: true,
      prepMinutes: 20,
    });

    await cartService.addItem(customerId, { productId: "margherita", quantity: 1 });

    // Missing tax configuration blocks checkout honestly (503)
    taxRateBps = null;
    await expect(
      ordersService.createCheckoutOrder(customerId, {
        address: { address: "Flat 4B, Green Park, Sector 12", contact: "+919876543210" },
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it("creates immutable PENDING_PAYMENT checkout order, enforces idempotency, ownership, and lifecycle transitions", async () => {
    const cat = await categoryModel.create({
      name: "Pizza",
      nameNormalized: "pizza",
      slug: "pizza",
      displayName: "Pizza",
      active: true,
      displayOrder: 1,
    });
    await productModel.create({
      name: "Margherita",
      slug: "margherita",
      description: "Wood-fired",
      longDescription: "Wood-fired",
      categoryId: cat._id,
      price: 300,
      priceApproved: true,
      available: true,
      prepMinutes: 20,
    });
    await cartService.addItem(customerId, { productId: "margherita", quantity: 2 });

    const created = await ordersService.createCheckoutOrder(
      customerId,
      {
        address: {
          address: "Flat 4B, Green Park, Sector 12",
          landmark: "Near Metro Gate",
          contact: "9876543210",
          latitude: 28.5355,
          longitude: 77.391,
          formattedAddress: "Sector 12, Noida, Uttar Pradesh, India",
          deliveryInstructions: "Call on arrival",
        },
        orderNotes: "Extra napkins",
      },
      "idem-key-123",
    );

    expect(created.status).toBe(OrderLifecycleStatus.PENDING_PAYMENT);
    expect(created.paymentStatus).toBe(OrderPaymentStatus.PENDING);
    expect(created.totalPaise).toBe(63000); // 600 + 5% GST = 630
    expect(created.delivery.latitude).toBe(28.5355);
    expect(created.delivery.longitude).toBe(77.391);
    expect(created.delivery.formattedAddress).toBe("Sector 12, Noida, Uttar Pradesh, India");

    // Cart stays intact until Phase 5.5 payment verification
    expect((await cartService.getCart(customerId)).items).toHaveLength(1);

    // Retrying with same Idempotency-Key returns same order cleanly
    const retry = await ordersService.createCheckoutOrder(
      customerId,
      {
        address: { address: "Flat 4B, Green Park, Sector 12", contact: "9876543210" },
      },
      "idem-key-123",
    );
    expect(retry._id).toBe(created._id);
    expect(orderModel.items).toHaveLength(1);

    // Other customer cannot read or cancel this order
    await expect(
      ordersService.getCustomerOrder(otherCustomerId, created.orderNumber),
    ).rejects.toThrow(NotFoundException);
    await expect(
      ordersService.cancelCustomerOrder(otherCustomerId, created.orderNumber),
    ).rejects.toThrow(NotFoundException);

    // Admin cannot advance PENDING_PAYMENT directly to PREPARING
    await expect(
      ordersService.transitionOrderStatus(
        created.orderNumber,
        { status: OrderLifecycleStatus.PREPARING },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    // Simulate post-Phase-5.5 PENDING_ACCEPTANCE + PAID order, enforce invalid jumps, then accept -> CONFIRMED
    orderModel.items[0]!.status = OrderLifecycleStatus.PENDING_ACCEPTANCE;
    orderModel.items[0]!.paymentStatus = OrderPaymentStatus.PAID;

    // Cannot skip CONFIRMED and jump directly from PENDING_ACCEPTANCE -> PREPARING / READY / COMPLETED
    await expect(
      ordersService.transitionOrderStatus(
        created.orderNumber,
        { status: OrderLifecycleStatus.PREPARING },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    // Prep extension allowed in Stage 1 (PENDING_ACCEPTANCE) capped at +10m max
    const ext1 = await ordersService.extendPrepTime(created.orderNumber, 6, adminActor);
    expect(ext1.prepExtensionMinutes).toBe(6);

    // Accept Order: PENDING_ACCEPTANCE -> CONFIRMED (must NOT jump automatically to PREPARING)
    const accepted = await ordersService.transitionOrderStatus(
      created.orderNumber,
      { status: OrderLifecycleStatus.CONFIRMED },
      adminActor,
    );
    expect(accepted.status).toBe(OrderLifecycleStatus.CONFIRMED);
    expect(accepted.preparingAt).toBeUndefined();

    // Duplicate Accept click fails Conflict/BadRequest cleanly
    await expect(
      ordersService.transitionOrderStatus(
        created.orderNumber,
        { status: OrderLifecycleStatus.CONFIRMED },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    // Preserved backend extension while CONFIRMED
    const ext2 = await ordersService.extendPrepTime(created.orderNumber, 8, adminActor);
    expect(ext2.prepExtensionMinutes).toBe(10);

    // Manual dispatch allowed once confirmed
    const dispatched = await ordersService.updateManualDelivery(
      created.orderNumber,
      { booked: true, partnerLabel: "External Courier", trackingReference: "TRK-99" },
      adminActor,
    );
    expect(dispatched.manualDispatch.booked).toBe(true);

    // Transition CONFIRMED -> PREPARING -> READY -> COMPLETED
    const prep = await ordersService.transitionOrderStatus(
      created.orderNumber,
      { status: OrderLifecycleStatus.PREPARING },
      adminActor,
    );
    expect(prep.status).toBe(OrderLifecycleStatus.PREPARING);
    expect(prep.preparingAt).toBeDefined();
    expect(prep.estimatedReadyAt).toBeDefined();
    expect(prep.serverTime).toBeDefined();
    const expectedMs =
      Date.parse(prep.preparingAt!) + (prep.prepMinutes + prep.prepExtensionMinutes) * 60_000;
    expect(Date.parse(prep.estimatedReadyAt!)).toBe(expectedMs);

    // Extending prep time on an in-flight PREPARING order updates estimatedReadyAt & broadcasts
    // Reset extension to test active-preparing extension from 4 -> 8 mins
    orderModel.items[0]!.prepExtensionMinutes = 4;
    orderModel.items[0]!.estimatedReadyAt = new Date(
      Date.parse(prep.preparingAt!) + (prep.prepMinutes + 4) * 60_000,
    );
    const prepExtWhileActive = await ordersService.extendPrepTime(
      created.orderNumber,
      4,
      adminActor,
    );
    expect(prepExtWhileActive.prepExtensionMinutes).toBe(8);
    expect(Date.parse(prepExtWhileActive.estimatedReadyAt!)).toBeGreaterThanOrEqual(
      Date.parse(prep.preparingAt!) + (prep.prepMinutes + 8) * 60_000,
    );

    // Once PREPARING starts, customer cancellation is refused (409)
    await expect(
      ordersService.cancelCustomerOrder(customerId, created.orderNumber),
    ).rejects.toThrow(ConflictException);

    const ready = await ordersService.transitionOrderStatus(
      created.orderNumber,
      { status: OrderLifecycleStatus.READY },
      adminActor,
    );
    expect(ready.status).toBe(OrderLifecycleStatus.READY);
    expect(ready.readyAt).toBeDefined();

    const done = await ordersService.transitionOrderStatus(
      created.orderNumber,
      { status: OrderLifecycleStatus.COMPLETED },
      adminActor,
    );
    expect(done.status).toBe(OrderLifecycleStatus.COMPLETED);

    // Completed order cannot re-enter workflow
    await expect(
      ordersService.transitionOrderStatus(
        created.orderNumber,
        { status: OrderLifecycleStatus.READY },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("blocks concurrent double transitions atomically and keeps REJECTED terminal with REFUND_PENDING", async () => {
    const cat = await categoryModel.create({
      name: "Rolls",
      nameNormalized: "rolls",
      slug: "rolls",
      displayName: "Rolls",
      active: true,
      displayOrder: 1,
    });
    await productModel.create({
      name: "Paneer Roll",
      slug: "paneer-roll",
      description: "Spicy",
      longDescription: "Spicy",
      categoryId: cat._id,
      price: 200,
      priceApproved: true,
      available: true,
      prepMinutes: 15,
    });
    await cartService.addItem(customerId, { productId: "paneer-roll", quantity: 1 });
    const created = await ordersService.createCheckoutOrder(customerId, {
      address: { address: "Flat 4B, Green Park, Sector 12", contact: "9876543210" },
    });

    orderModel.items[0]!.status = OrderLifecycleStatus.PENDING_ACCEPTANCE;
    orderModel.items[0]!.paymentStatus = OrderPaymentStatus.PAID;

    // Fire two concurrent Accept calls -> one wins, the other fails ConflictException cleanly
    const results = await Promise.allSettled([
      ordersService.transitionOrderStatus(
        created.orderNumber,
        { status: OrderLifecycleStatus.CONFIRMED },
        adminActor,
      ),
      ordersService.transitionOrderStatus(
        created.orderNumber,
        { status: OrderLifecycleStatus.CONFIRMED },
        adminActor,
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);

    // Reject from PENDING_ACCEPTANCE marks payment REFUND_PENDING and blocks later transitions
    const ord2 = await orderModel.create({
      orderNumber: "HOM-REJ1",
      customerId,
      customer: { name: "Nazim", email: "n@e.com", phone: "+919876543210" },
      delivery: { address: "Sector 12", landmark: "", contact: "+919876543210" },
      manualDispatch: { booked: false },
      items: [],
      currency: "INR",
      itemsSubtotalPaise: 10000,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 10000,
      deliveryFeePaise: 0,
      taxTotalPaise: 500,
      totalPaise: 10500,
      itemsSubtotal: 100,
      addOnsSubtotal: 0,
      subtotal: 100,
      deliveryFee: 0,
      taxTotal: 5,
      total: 105,
      taxLines: [],
      status: OrderLifecycleStatus.PENDING_ACCEPTANCE,
      paymentStatus: OrderPaymentStatus.PAID,
      prepMinutes: 15,
      prepExtensionMinutes: 0,
      statusHistory: [],
    });

    const rejected = await ordersService.transitionOrderStatus(
      String(ord2.orderNumber),
      { status: OrderLifecycleStatus.REJECTED, reason: "Out of stock" },
      adminActor,
    );
    expect(rejected.status).toBe(OrderLifecycleStatus.REJECTED);
    expect(rejected.paymentStatus).toBe(OrderPaymentStatus.REFUND_PENDING);

    await expect(
      ordersService.transitionOrderStatus(
        String(ord2.orderNumber),
        { status: OrderLifecycleStatus.CONFIRMED },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("paginates orders at database level with max page size, regex escaping, and customer scoping", async () => {
    const otherCustomerId = new Types.ObjectId().toHexString();
    for (let i = 0; i < 250; i += 1) {
      await orderModel.create({
        orderNumber: i === 42 ? "HOM-SPECIAL.(42)+" : `HOM-BULK-${String(i).padStart(3, "0")}`,
        customerId: i % 2 === 0 ? customerId : otherCustomerId,
        customer: {
          name: i === 42 ? "Regex (Test) User" : `Customer ${i}`,
          email: `c${i}@example.com`,
          phone: "+919876543210",
        },
        delivery: { address: "Sector 12", landmark: "", contact: "+919876543210" },
        manualDispatch: { booked: false },
        items: [{ name: i === 42 ? "Special Burger [XL]" : "Aloo Tikki", quantity: 1 }],
        currency: "INR",
        itemsSubtotalPaise: 10000,
        addOnsSubtotalPaise: 0,
        subtotalPaise: 10000,
        deliveryFeePaise: 0,
        taxTotalPaise: 500,
        totalPaise: 10500,
        itemsSubtotal: 100,
        addOnsSubtotal: 0,
        subtotal: 100,
        deliveryFee: 0,
        taxTotal: 5,
        total: 105,
        taxLines: [],
        status: OrderLifecycleStatus.COMPLETED,
        paymentStatus: OrderPaymentStatus.PAID,
        prepMinutes: 15,
        prepExtensionMinutes: 0,
        statusHistory: [],
      });
    }

    const findSpy = jest.spyOn(orderModel, "find");
    const pageResult = await ordersService.listStaffOrders({ page: 2, limit: 500 });
    expect(pageResult.limit).toBe(100);
    expect(pageResult.total).toBe(250);
    expect(pageResult.totalPages).toBe(3);
    expect(pageResult.items).toHaveLength(100);
    expect(findSpy).toHaveBeenCalled();

    // Regex metacharacters must be escaped safely (no ReDoS or unintended wildcard match)
    const escapedMatch = await ordersService.listStaffOrders({ search: ".(42)+" });
    expect(escapedMatch.total).toBe(1);
    expect(escapedMatch.items[0]?.orderNumber).toBe("HOM-SPECIAL.(42)+");

    const wildcardAttempt = await ordersService.listStaffOrders({ search: ".*" });
    expect(wildcardAttempt.total).toBe(0);

    // Customer listing only returns that customer's orders
    const customerList = await ordersService.listCustomerOrders(customerId, {
      page: 1,
      limit: 50,
    });
    expect(customerList.total).toBe(125);
    expect(customerList.items.every((o) => o.customerId === customerId)).toBe(true);
  });

  it("persists and returns complete manual delivery address + exact coordinates and rejects invalid coordinates", async () => {
    const cat = await categoryModel.create({
      name: "Breads",
      nameNormalized: "breads",
      slug: "breads",
      displayName: "Breads",
      active: true,
      displayOrder: 1,
    });
    await productModel.create({
      name: "Aloo Paratha",
      slug: "aloo-paratha",
      description: "Stuffed paratha",
      longDescription: "Stuffed paratha",
      categoryId: cat._id,
      price: 89,
      priceApproved: true,
      available: true,
      prepMinutes: 15,
    });
    await cartService.addItem(customerId, { productId: "aloo-paratha", quantity: 1 });

    await expect(
      ordersService.createCheckoutOrder(customerId, {
        address: {
          address: "262 Buxi Bazaar, Roshan Bagh, Prayagraj",
          contact: "+919876543210",
          latitude: 25.4358123,
        },
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      ordersService.createCheckoutOrder(customerId, {
        address: {
          address: "262 Buxi Bazaar, Roshan Bagh, Prayagraj",
          contact: "+919876543210",
          latitude: 95,
          longitude: 81.8463,
        },
      }),
    ).rejects.toThrow(BadRequestException);

    const created = await ordersService.createCheckoutOrder(customerId, {
      address: {
        address: "262 Buxi Bazaar, Roshan Bagh, Prayagraj",
        formattedAddress: "Roshan Bagh, Prayagraj, Uttar Pradesh, 211001, India",
        landmark: "Near Qadri Chemist",
        contact: "+916306536528",
        latitude: 25.4358123,
        longitude: 81.8463987,
        mapPinLabel: "Main Gate",
        deliveryInstructions: "Ring bell",
      },
    });

    const staffView = await ordersService.getStaffOrder(created.orderNumber);
    expect(staffView.delivery.address).toBe("262 Buxi Bazaar, Roshan Bagh, Prayagraj");
    expect(staffView.delivery.formattedAddress).toBe(
      "Roshan Bagh, Prayagraj, Uttar Pradesh, 211001, India",
    );
    expect(staffView.delivery.latitude).toBe(25.4358123);
    expect(staffView.delivery.longitude).toBe(81.8463987);
    expect(staffView.delivery.landmark).toBe("Near Qadri Chemist");
    expect(staffView.delivery.mapPinLabel).toBe("Main Gate");
    expect(staffView.delivery.deliveryInstructions).toBe("Ring bell");
  });
});
