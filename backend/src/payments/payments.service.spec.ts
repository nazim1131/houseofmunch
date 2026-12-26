import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Types } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { Role } from "../common/enums/role.enum";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import { PaymentsService } from "./payments.service";
import type {
  RazorpayOrderEntity,
  RazorpayPaymentEntity,
  RazorpayProvider,
  RazorpayRefundEntity,
} from "./razorpay-provider.interface";

describe("PaymentsService", () => {
  let orderModel: InMemoryModel;
  let webhookEventModel: InMemoryModel;
  let ordersService: { toView: jest.Mock };
  let cartService: { clearCart: jest.Mock };
  let razorpayProvider: jest.Mocked<RazorpayProvider>;
  let service: PaymentsService;

  const customerId = new Types.ObjectId().toString();
  const otherCustomerId = new Types.ObjectId().toString();

  async function reloadOrder(id: unknown) {
    const doc = await orderModel.findOne({ _id: id }).exec();
    if (!doc || Array.isArray(doc)) {
      throw new Error("Expected single order document");
    }
    return doc;
  }

  async function seedPendingOrder(overrides: Record<string, unknown> = {}) {
    return orderModel.create({
      orderNumber: "HOM-TEST01",
      customerId: new Types.ObjectId(customerId),
      customer: { name: "Nazim", email: "nazim@example.com", phone: "+919800000001" },
      delivery: { address: "22B Baker Street", landmark: "Gate 1", contact: "+919800000001" },
      manualDispatch: { booked: false },
      items: [],
      currency: "INR",
      itemsSubtotalPaise: 50000,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 50000,
      deliveryFeePaise: 0,
      taxTotalPaise: 2500,
      totalPaise: 52500,
      itemsSubtotal: 500,
      addOnsSubtotal: 0,
      subtotal: 500,
      deliveryFee: 0,
      taxTotal: 25,
      total: 525,
      taxLines: [],
      orderNotes: "",
      prepMinutes: 15,
      prepExtensionMinutes: 0,
      status: OrderLifecycleStatus.PENDING_PAYMENT,
      paymentStatus: OrderPaymentStatus.PENDING,
      statusHistory: [],
      ...overrides,
    });
  }

  beforeEach(() => {
    orderModel = new InMemoryModel(["orderNumber"]);
    webhookEventModel = new InMemoryModel(["eventId"]);
    ordersService = {
      toView: jest.fn((doc) => ({
        _id: String(doc._id),
        id: doc.orderNumber as string,
        orderNumber: doc.orderNumber as string,
        status: doc.status as OrderLifecycleStatus,
        paymentStatus: doc.paymentStatus as OrderPaymentStatus,
        totalPaise: doc.totalPaise as number,
        razorpayOrderId: doc.razorpayOrderId as string | undefined,
        razorpayPaymentId: doc.razorpayPaymentId as string | undefined,
        razorpayRefundId: doc.razorpayRefundId as string | undefined,
        refundStatus: doc.refundStatus as string | undefined,
      })),
    };
    cartService = {
      clearCart: jest.fn().mockResolvedValue({ items: [], totalQuantity: 0 }),
    };
    razorpayProvider = {
      isCheckoutConfigured: jest.fn().mockReturnValue(true),
      isWebhookConfigured: jest.fn().mockReturnValue(true),
      getPublicKeyId: jest.fn().mockReturnValue("rzp_test_hom"),
      createOrder: jest.fn(),
      fetchPayment: jest.fn(),
      capturePayment: jest.fn(),
      createRefund: jest.fn(),
      verifyCheckoutSignature: jest.fn().mockReturnValue(true),
      verifyWebhookSignature: jest.fn().mockReturnValue(true),
    };

    service = new PaymentsService(
      orderModel as never,
      webhookEventModel as never,
      razorpayProvider,
      ordersService as never,
      cartService as never,
    );
  });

  it("creates Razorpay order using authoritative server total and enforces ownership", async () => {
    const order = await seedPendingOrder();
    razorpayProvider.createOrder.mockResolvedValue({
      id: "order_rzp_1",
      entity: "order",
      amount: 52500,
      amount_paid: 0,
      amount_due: 52500,
      currency: "INR",
      receipt: "HOM-TEST01",
      status: "created",
    } as RazorpayOrderEntity);

    await expect(service.createRazorpayOrder(otherCustomerId, String(order._id))).rejects.toThrow(
      NotFoundException,
    );

    const session = await service.createRazorpayOrder(customerId, String(order._id));
    expect(session).toEqual({
      orderId: String(order._id),
      orderNumber: "HOM-TEST01",
      razorpayOrderId: "order_rzp_1",
      amountPaise: 52500,
      currency: "INR",
      keyId: "rzp_test_hom",
    });

    // Idempotent reuse when already assigned razorpayOrderId
    const secondSession = await service.createRazorpayOrder(customerId, "HOM-TEST01");
    expect(secondSession.razorpayOrderId).toBe("order_rzp_1");
    expect(razorpayProvider.createOrder).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid signature, amount mismatch, currency mismatch, and prevents double payment", async () => {
    const order = await seedPendingOrder({ razorpayOrderId: "order_rzp_2" });

    razorpayProvider.verifyCheckoutSignature.mockReturnValueOnce(false);
    await expect(
      service.verifyCustomerPayment(customerId, {
        orderId: String(order._id),
        razorpayOrderId: "order_rzp_2",
        razorpayPaymentId: "pay_1",
        razorpaySignature: "bad_sig",
      }),
    ).rejects.toThrow(BadRequestException);

    // Amount mismatch
    razorpayProvider.fetchPayment.mockResolvedValueOnce({
      id: "pay_1",
      entity: "payment",
      amount: 10000,
      currency: "INR",
      status: "captured",
      order_id: "order_rzp_2",
    } as RazorpayPaymentEntity);
    await expect(
      service.verifyCustomerPayment(customerId, {
        orderId: String(order._id),
        razorpayOrderId: "order_rzp_2",
        razorpayPaymentId: "pay_1",
        razorpaySignature: "good_sig",
      }),
    ).rejects.toThrow(BadRequestException);

    // Currency mismatch
    razorpayProvider.fetchPayment.mockResolvedValueOnce({
      id: "pay_1",
      entity: "payment",
      amount: 52500,
      currency: "USD",
      status: "captured",
      order_id: "order_rzp_2",
    } as RazorpayPaymentEntity);
    await expect(
      service.verifyCustomerPayment(customerId, {
        orderId: String(order._id),
        razorpayOrderId: "order_rzp_2",
        razorpayPaymentId: "pay_1",
        razorpaySignature: "good_sig",
      }),
    ).rejects.toThrow(BadRequestException);

    // Order still unpaid; now authorized -> capture -> CONFIRMED + PAID
    razorpayProvider.fetchPayment.mockResolvedValueOnce({
      id: "pay_1",
      entity: "payment",
      amount: 52500,
      currency: "INR",
      status: "authorized",
      order_id: "order_rzp_2",
      method: "upi",
    } as RazorpayPaymentEntity);
    razorpayProvider.capturePayment.mockResolvedValueOnce({
      id: "pay_1",
      entity: "payment",
      amount: 52500,
      currency: "INR",
      status: "captured",
      order_id: "order_rzp_2",
      method: "upi",
    } as RazorpayPaymentEntity);

    const verified = await service.verifyCustomerPayment(customerId, {
      orderId: String(order._id),
      razorpayOrderId: "order_rzp_2",
      razorpayPaymentId: "pay_1",
      razorpaySignature: "good_sig",
    });

    expect(verified.verified).toBe(true);
    expect(verified.alreadyVerified).toBe(false);
    expect(verified.order.status).toBe(OrderLifecycleStatus.PENDING_ACCEPTANCE);
    expect(verified.order.paymentStatus).toBe(OrderPaymentStatus.PAID);
    expect(cartService.clearCart).toHaveBeenCalledWith(customerId);

    // Same paymentId is idempotent; different paymentId fails conflict
    const retrySame = await service.verifyCustomerPayment(customerId, {
      orderId: String(order._id),
      razorpayOrderId: "order_rzp_2",
      razorpayPaymentId: "pay_1",
      razorpaySignature: "good_sig",
    });
    expect(retrySame.alreadyVerified).toBe(true);
    expect(cartService.clearCart).toHaveBeenCalledTimes(1);

    await expect(
      service.verifyCustomerPayment(customerId, {
        orderId: String(order._id),
        razorpayOrderId: "order_rzp_2",
        razorpayPaymentId: "pay_different",
        razorpaySignature: "good_sig",
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("handles failed payment without marking order confirmed or clearing cart", async () => {
    const order = await seedPendingOrder({ razorpayOrderId: "order_rzp_fail" });

    razorpayProvider.fetchPayment.mockResolvedValueOnce({
      id: "pay_fail_1",
      entity: "payment",
      amount: 52500,
      currency: "INR",
      status: "failed",
      order_id: "order_rzp_fail",
      error_description: "Insufficient funds",
    } as RazorpayPaymentEntity);

    await expect(
      service.verifyCustomerPayment(customerId, {
        orderId: String(order._id),
        razorpayOrderId: "order_rzp_fail",
        razorpayPaymentId: "pay_fail_1",
        razorpaySignature: "good_sig",
      }),
    ).rejects.toThrow("Insufficient funds");

    const updated = await reloadOrder(order._id);
    expect(updated.status).toBe(OrderLifecycleStatus.PENDING_PAYMENT);
    expect(updated.paymentStatus).toBe(OrderPaymentStatus.FAILED);
    expect(updated.paymentFailureReason).toBe("Insufficient funds");
    expect(cartService.clearCart).not.toHaveBeenCalled();
  });

  it("enforces webhook signature, idempotency, mismatch protection, and refund reconciliation", async () => {
    const order = await seedPendingOrder({ razorpayOrderId: "order_rzp_wh" });

    razorpayProvider.verifyWebhookSignature.mockReturnValueOnce(false);
    await expect(
      service.handleWebhook(Buffer.from("{}"), "bad_sig", { event: "payment.captured" }, "evt_bad"),
    ).rejects.toThrow(UnauthorizedException);

    // Mismatched amount webhook does NOT confirm order
    await expect(
      service.handleWebhook(
        Buffer.from('{"event":"payment.captured"}'),
        "sig",
        {
          event: "payment.captured",
          payload: {
            payment: {
              entity: {
                id: "pay_tampered",
                entity: "payment",
                amount: 100,
                currency: "INR",
                status: "captured",
                order_id: "order_rzp_wh",
              },
            },
          },
        },
        "evt_mismatch_1",
      ),
    ).resolves.toEqual({
      received: true,
      duplicate: false,
      eventId: "evt_mismatch_1",
      event: "payment.captured",
      outcome: "REJECTED",
    });

    let reloaded = await reloadOrder(order._id);
    expect(reloaded.status).toBe(OrderLifecycleStatus.PENDING_PAYMENT);
    expect(reloaded.paymentStatus).toBe(OrderPaymentStatus.PENDING);

    // Valid capture webhook confirms order + clears cart
    const ack1 = await service.handleWebhook(
      Buffer.from('{"event":"payment.captured"}'),
      "sig",
      {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_wh_ok",
              entity: "payment",
              amount: 52500,
              currency: "INR",
              status: "captured",
              order_id: "order_rzp_wh",
              method: "card",
            },
          },
        },
      },
      "evt_cap_1",
    );
    expect(ack1.outcome).toBe("PROCESSED");
    expect(ack1.duplicate).toBe(false);
    expect(cartService.clearCart).toHaveBeenCalledTimes(1);

    // Duplicate webhook delivery with same eventId does not mutate or clear cart again
    const ackDup = await service.handleWebhook(
      Buffer.from('{"event":"payment.captured"}'),
      "sig",
      {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_wh_ok",
              entity: "payment",
              amount: 52500,
              currency: "INR",
              status: "captured",
              order_id: "order_rzp_wh",
            },
          },
        },
      },
      "evt_cap_1",
    );
    expect(ackDup.duplicate).toBe(true);
    expect(ackDup.outcome).toBe("DUPLICATE");
    expect(cartService.clearCart).toHaveBeenCalledTimes(1);

    // Cancel order before preparation -> REFUND_PENDING, Admin initiates refund, webhook marks REFUNDED
    reloaded = await reloadOrder(order._id);
    reloaded.status = OrderLifecycleStatus.CANCELLED;
    reloaded.paymentStatus = OrderPaymentStatus.REFUND_PENDING;
    await (reloaded as unknown as { save(): Promise<unknown> }).save();

    razorpayProvider.createRefund.mockResolvedValueOnce({
      id: "rfnd_1",
      entity: "refund",
      amount: 52500,
      currency: "INR",
      payment_id: "pay_wh_ok",
      status: "pending",
    } as RazorpayRefundEntity);

    const adminRefund = await service.initiateAdminRefund(
      String(order._id),
      { reason: "Customer cancelled" },
      {
        id: "admin-1",
        name: "Admin Owner",
        role: Role.ADMIN,
        sessionId: "sess-1",
        permissions: [],
      },
    );
    expect(adminRefund.razorpayRefundId).toBe("rfnd_1");
    expect(adminRefund.refundStatus).toBe("pending");

    // Reconcile refund.processed webhook
    const refundAck = await service.handleWebhook(
      Buffer.from('{"event":"refund.processed"}'),
      "sig",
      {
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_1",
              payment_id: "pay_wh_ok",
              amount: 52500,
              currency: "INR",
              status: "processed",
            },
          },
        },
      },
      "evt_rfnd_processed",
    );
    expect(refundAck.outcome).toBe("PROCESSED");

    reloaded = await reloadOrder(order._id);
    expect(reloaded.paymentStatus).toBe(OrderPaymentStatus.REFUNDED);
    expect(reloaded.refundStatus).toBe("processed");
  });
});
