import { ConflictException, ServiceUnavailableException } from "@nestjs/common";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import type { OrderView } from "../orders/orders.service";
import { PaymentsService } from "../payments/payments.service";
import {
  evaluateScheduleWindow,
  istDateTimeToUtc,
  StoreAvailabilityService,
} from "./store-availability.service";

function ist(year: number, month: number, day: number, hour: number, minute: number): Date {
  return istDateTimeToUtc(year, month, day, hour * 60 + minute);
}

describe("StoreAvailabilityService (Overnight Asia/Kolkata Schedule & Manual Overrides)", () => {
  it("evaluates 06:00 AM to 02:30 AM overnight IST schedule accurately across boundaries", () => {
    // 05:59 AM IST -> CLOSED, next opening 06:00 AM same day
    const at0559 = ist(2026, 12, 23, 5, 59);
    const s0559 = evaluateScheduleWindow("06:00 AM", "02:30 AM", at0559);
    expect(s0559.withinScheduledHours).toBe(false);
    expect(s0559.nextOpeningAt?.toISOString()).toBe(ist(2026, 12, 23, 6, 0).toISOString());

    // 06:00 AM IST -> OPEN, next closing 02:30 AM next day
    const at0600 = ist(2026, 12, 23, 6, 0);
    const s0600 = evaluateScheduleWindow("06:00 AM", "02:30 AM", at0600);
    expect(s0600.withinScheduledHours).toBe(true);
    expect(s0600.nextClosingAt?.toISOString()).toBe(ist(2026, 12, 24, 2, 30).toISOString());

    // 00:00 AM (Midnight) IST -> OPEN
    const atMidnight = ist(2026, 12, 24, 0, 0);
    expect(evaluateScheduleWindow("06:00 AM", "02:30 AM", atMidnight).withinScheduledHours).toBe(
      true,
    );

    // 02:29 AM IST -> OPEN
    const at0229 = ist(2026, 12, 24, 2, 29);
    const s0229 = evaluateScheduleWindow("06:00 AM", "02:30 AM", at0229);
    expect(s0229.withinScheduledHours).toBe(true);
    expect(s0229.nextClosingAt?.toISOString()).toBe(ist(2026, 12, 24, 2, 30).toISOString());

    // 02:30 AM IST -> CLOSED, next opening 06:00 AM same day
    const at0230 = ist(2026, 12, 24, 2, 30);
    const s0230 = evaluateScheduleWindow("06:00 AM", "02:30 AM", at0230);
    expect(s0230.withinScheduledHours).toBe(false);
    expect(s0230.nextOpeningAt?.toISOString()).toBe(ist(2026, 12, 24, 6, 0).toISOString());
  });

  it("enforces FORCE_CLOSED / FORCE_OPEN and automatically reverts to AUTO at the next boundary", async () => {
    const updateCalls: Array<Record<string, unknown>> = [];
    let persistedDoc: Record<string, unknown> = {
      _id: "settings-1",
      key: "default",
      businessName: "House Of Munch",
      openingTime: "06:00 AM",
      closingTime: "02:30 AM",
      storeOpen: false,
      overrideMode: "FORCE_CLOSED",
      overrideExpiresAt: ist(2026, 12, 24, 6, 0),
    };

    const mockModel = {
      findOne: () => ({
        exec: async () => ({ ...persistedDoc }),
      }),
      updateOne: (_q: unknown, update: { $set: Record<string, unknown> }) => ({
        exec: async () => {
          updateCalls.push(update.$set);
          persistedDoc = { ...persistedDoc, ...update.$set };
          return { modifiedCount: 1 };
        },
      }),
    };

    const service = new StoreAvailabilityService(mockModel as never);

    // At 10:00 AM IST while FORCE_CLOSED is active -> CLOSED, throws STORE_CLOSED
    const duringOverride = ist(2026, 12, 23, 10, 0);
    const closedAvail = await service.getAvailability(duringOverride);
    expect(closedAvail.storeOpen).toBe(false);
    expect(closedAvail.overrideMode).toBe("FORCE_CLOSED");
    expect(closedAvail.effectiveSource).toBe("MANUAL_OVERRIDE");
    await expect(service.assertStoreOpenOrThrow(duringOverride)).rejects.toThrow(
      ServiceUnavailableException,
    );

    // At 06:00 AM IST next day -> expires and reverts to AUTO (OPEN)
    const atExpiry = ist(2026, 12, 24, 6, 0);
    const revertedAvail = await service.getAvailability(atExpiry);
    expect(revertedAvail.storeOpen).toBe(true);
    expect(revertedAvail.overrideMode).toBe("AUTO");
    expect(revertedAvail.effectiveSource).toBe("SCHEDULE");
    expect(updateCalls.length).toBe(1);
    expect(updateCalls[0]!.overrideMode).toBe("AUTO");

    // FORCE_OPEN during 03:30 AM closed window -> OPEN until 02:30 AM next day, then reverts to AUTO
    persistedDoc = {
      ...persistedDoc,
      storeOpen: true,
      overrideMode: "FORCE_OPEN",
      overrideExpiresAt: ist(2026, 12, 25, 2, 30),
    };
    const at0330 = ist(2026, 12, 24, 3, 30);
    const forceOpenAvail = await service.getAvailability(at0330);
    expect(forceOpenAvail.storeOpen).toBe(true);
    expect(forceOpenAvail.overrideMode).toBe("FORCE_OPEN");

    const afterCloseBoundary = ist(2026, 12, 25, 2, 30);
    const autoClosedAgain = await service.getAvailability(afterCloseBoundary);
    expect(autoClosedAgain.storeOpen).toBe(false);
    expect(autoClosedAgain.overrideMode).toBe("AUTO");
  });

  it("blocks new Razorpay payment initiation while closed and reconciles closing-race payments safely", async () => {
    const orderDoc: Record<string, unknown> = {
      _id: "order-race-1",
      orderNumber: "HOM-RACE1",
      customerId: "67a111111111111111111111",
      status: OrderLifecycleStatus.PENDING_PAYMENT,
      paymentStatus: OrderPaymentStatus.PENDING,
      currency: "INR",
      totalPaise: 25000,
      total: 250,
      razorpayOrderId: "order_rp_1",
      statusHistory: [],
    };

    const orderModel = {
      findOne: () => ({ exec: async () => orderDoc }),
      findOneAndUpdate: (_q: unknown, update: { $set: Record<string, unknown> }) => ({
        exec: async () => {
          Object.assign(orderDoc, update.$set);
          return { ...orderDoc };
        },
      }),
    };

    const closedAvailability = {
      assertStoreOpenOrThrow: jest.fn().mockRejectedValue(
        new ServiceUnavailableException({
          code: "STORE_CLOSED",
          message: "Store closed",
        }),
      ),
      getAvailability: jest.fn().mockResolvedValue({
        storeOpen: false,
        canOrder: false,
        status: "CLOSED",
        closedMessage: "House Of Munch is currently closed.",
      }),
    };

    const mockRzp = {
      getPublicKeyId: () => "rzp_test_123",
      verifyCheckoutSignature: () => true,
      fetchPayment: async () => ({
        id: "pay_captured_race",
        order_id: "order_rp_1",
        status: "captured",
        amount: 25000,
        currency: "INR",
        method: "upi",
      }),
    };

    const mockOrdersService = {
      toView: (doc: Record<string, unknown>) =>
        ({
          _id: String(doc._id),
          id: String(doc.orderNumber),
          orderNumber: String(doc.orderNumber),
          customerId: String(doc.customerId),
          customer: { name: "Test", email: "t@e.in", phone: "+919999999999" },
          status: doc.status as OrderLifecycleStatus,
          paymentStatus: doc.paymentStatus as OrderPaymentStatus,
          totalPaise: 25000,
          total: 250,
        }) as unknown as OrderView,
    };

    const mockRealtime = { emitOrderEvent: jest.fn() };
    const mockDispatcher = { dispatchOrderEvent: jest.fn().mockResolvedValue({}) };

    const paymentsService = new PaymentsService(
      orderModel as never,
      null,
      mockRzp as never,
      mockOrdersService as never,
      { clearCart: jest.fn() } as never,
      mockDispatcher as never,
      mockRealtime as never,
      closedAvailability as never,
    );

    // 1. Initiating a new Razorpay order while closed is rejected
    await expect(
      paymentsService.createRazorpayOrder("67a111111111111111111111", "HOM-RACE1"),
    ).rejects.toThrow(ServiceUnavailableException);

    // 2. Payment captured during closing race is preserved as CANCELLED + REFUND_PENDING (never PENDING_ACCEPTANCE)
    await expect(
      paymentsService.verifyCustomerPayment("67a111111111111111111111", {
        orderId: "HOM-RACE1",
        razorpayOrderId: "order_rp_1",
        razorpayPaymentId: "pay_captured_race",
        razorpaySignature: "sig",
      }),
    ).rejects.toThrow(ConflictException);

    expect(orderDoc.status).toBe(OrderLifecycleStatus.CANCELLED);
    expect(orderDoc.paymentStatus).toBe(OrderPaymentStatus.REFUND_PENDING);
    expect(orderDoc.razorpayPaymentId).toBe("pay_captured_race");
    expect(mockDispatcher.dispatchOrderEvent).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "REFUND_INITIATED" }),
    );
  });
});
