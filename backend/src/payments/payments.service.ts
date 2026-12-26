import { createHash } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import type { AuthenticatedUser } from "../auth/decorators/auth.decorators";
import { CartService } from "../cart/cart.service";
import { NotificationDispatcherService } from "../notifications/notification-dispatcher.service";
import type { OrderNotificationEventType } from "../notifications/schemas/notification-log.schema";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import { OrdersService, type OrderView } from "../orders/orders.service";
import { Order, type OrderDocument } from "../orders/schemas/order.schema";
import { OrdersRealtimeService } from "../realtime/orders-realtime.service";
import { StoreAvailabilityService } from "../settings/store-availability.service";
import type { InitiateRefundDto, VerifyRazorpayPaymentDto } from "./dto/payment.dto";
import {
  RAZORPAY_PROVIDER_TOKEN,
  type RazorpayPaymentEntity,
  type RazorpayProvider,
} from "./razorpay-provider.interface";
import {
  PaymentWebhookEvent,
  type PaymentWebhookEventDocument,
} from "./schemas/payment-webhook-event.schema";

export interface RazorpayCheckoutSessionView {
  orderId: string;
  orderNumber: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: "INR";
  keyId: string;
}

export interface VerifyRazorpayPaymentResult {
  verified: boolean;
  alreadyVerified: boolean;
  order: OrderView;
}

export interface RazorpayWebhookAckView {
  received: boolean;
  duplicate: boolean;
  eventId: string;
  event: string;
  outcome: "PROCESSED" | "IGNORED" | "REJECTED" | "DUPLICATE";
}

interface WebhookRefundEntity {
  id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: string;
}

interface RazorpayWebhookPayloadShape {
  id?: string;
  event?: string;
  payload?: {
    payment?: {
      entity?: RazorpayPaymentEntity;
    };
    refund?: {
      entity?: WebhookRefundEntity;
    };
  };
}

function isObjectIdString(value: string): boolean {
  return Types.ObjectId.isValid(value) && new Types.ObjectId(value).toString() === value;
}

function isMongoDuplicateError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @Optional()
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument> | null,
    @Optional()
    @InjectModel(PaymentWebhookEvent.name)
    private readonly webhookEventModel: Model<PaymentWebhookEventDocument> | null,
    @Inject(RAZORPAY_PROVIDER_TOKEN)
    private readonly razorpayProvider: RazorpayProvider,
    private readonly ordersService: OrdersService,
    private readonly cartService: CartService,
    @Optional()
    private readonly notificationDispatcher?: NotificationDispatcherService,
    @Optional()
    private readonly realtimeService?: OrdersRealtimeService,
    @Optional()
    private readonly storeAvailabilityService?: StoreAvailabilityService,
  ) {}

  private publishPaymentSideEffects(
    realtimeEvent: "order:confirmed" | "order:updated",
    view: OrderView,
    notificationEvent?: OrderNotificationEventType,
    options?: { dedupeKeySuffix?: string; refundId?: string; refundAmountPaise?: number },
  ): void {
    try {
      this.realtimeService?.emitOrderEvent(realtimeEvent, view);
    } catch {
      this.logger.warn(`Realtime emit failed for payment order #${view.orderNumber}.`);
    }

    if (notificationEvent && this.notificationDispatcher) {
      void this.notificationDispatcher
        .dispatchOrderEvent({
          eventType: notificationEvent,
          order: view,
          dedupeKeySuffix: options?.dedupeKeySuffix,
          meta: {
            refundId: options?.refundId,
            refundAmountPaise: options?.refundAmountPaise,
          },
        })
        .catch(() => {
          this.logger.warn(
            `Payment notification dispatch failed for #${view.orderNumber} (${notificationEvent}).`,
          );
        });
    }
  }

  private requireOrderModel(): Model<OrderDocument> {
    if (!this.orderModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.orderModel;
  }

  private requireWebhookEventModel(): Model<PaymentWebhookEventDocument> {
    if (!this.webhookEventModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.webhookEventModel;
  }

  private async resolveOrder(idOrNumber: string, customerId?: string): Promise<OrderDocument> {
    const model = this.requireOrderModel();
    const trimmed = idOrNumber.trim();
    const filter: Record<string, unknown> = isObjectIdString(trimmed)
      ? { _id: new Types.ObjectId(trimmed) }
      : { orderNumber: trimmed };
    if (customerId) {
      filter.customerId = new Types.ObjectId(customerId);
    }

    const order = await model.findOne(filter).exec();
    if (!order) {
      throw new NotFoundException("Order not found.");
    }
    return order;
  }

  async createRazorpayOrder(
    customerId: string,
    orderIdOrNumber: string,
  ): Promise<RazorpayCheckoutSessionView> {
    const order = await this.resolveOrder(orderIdOrNumber, customerId);

    if (order.paymentStatus === OrderPaymentStatus.PAID) {
      throw new ConflictException(`Order #${order.orderNumber} is already paid.`);
    }
    if (order.status !== OrderLifecycleStatus.PENDING_PAYMENT) {
      throw new ConflictException(
        `Payment can only be initiated when order status is PENDING_PAYMENT (current: ${order.status}).`,
      );
    }
    if (order.currency !== "INR" || !Number.isInteger(order.totalPaise) || order.totalPaise < 100) {
      throw new BadRequestException("Order has an invalid payable INR amount.");
    }

    await this.storeAvailabilityService?.assertStoreOpenOrThrow();

    const keyId = this.razorpayProvider.getPublicKeyId();

    if (order.razorpayOrderId?.trim()) {
      return {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        razorpayOrderId: order.razorpayOrderId.trim(),
        amountPaise: order.totalPaise,
        currency: "INR",
        keyId,
      };
    }

    const rpOrder = await this.razorpayProvider.createOrder({
      amountPaise: order.totalPaise,
      currency: "INR",
      receipt: order.orderNumber,
      notes: {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
      },
    });

    if (rpOrder.currency !== "INR" || rpOrder.amount !== order.totalPaise) {
      this.logger.warn(
        `Security alert: Razorpay order response mismatch for order #${order.orderNumber}: expected ${order.totalPaise} INR, received ${rpOrder.amount} ${rpOrder.currency}`,
      );
      throw new ConflictException("Gateway order total mismatch detected.");
    }

    order.razorpayOrderId = rpOrder.id;
    order.paymentFailureReason = undefined;
    await order.save();

    return {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      razorpayOrderId: rpOrder.id,
      amountPaise: order.totalPaise,
      currency: "INR",
      keyId,
    };
  }

  async verifyCustomerPayment(
    customerId: string,
    dto: VerifyRazorpayPaymentDto,
  ): Promise<VerifyRazorpayPaymentResult> {
    const order = await this.resolveOrder(dto.orderId, customerId);
    const rpOrderId = dto.razorpayOrderId.trim();
    const rpPaymentId = dto.razorpayPaymentId.trim();
    const rpSignature = dto.razorpaySignature.trim();

    if (!order.razorpayOrderId || order.razorpayOrderId !== rpOrderId) {
      throw new BadRequestException("Razorpay order ID does not match this order.");
    }

    const signatureValid = this.razorpayProvider.verifyCheckoutSignature({
      razorpayOrderId: rpOrderId,
      razorpayPaymentId: rpPaymentId,
      razorpaySignature: rpSignature,
    });
    if (!signatureValid) {
      this.logger.warn(
        `Security alert: Invalid Razorpay checkout signature rejected for order #${order.orderNumber}.`,
      );
      throw new BadRequestException("Invalid Razorpay payment signature.");
    }

    if (order.paymentStatus === OrderPaymentStatus.PAID) {
      if (order.razorpayPaymentId === rpPaymentId) {
        return {
          verified: true,
          alreadyVerified: true,
          order: this.ordersService.toView(order),
        };
      }
      throw new ConflictException(`Order #${order.orderNumber} has already been paid.`);
    }

    if (order.status !== OrderLifecycleStatus.PENDING_PAYMENT) {
      throw new ConflictException(`Cannot verify payment when order status is ${order.status}.`);
    }

    let payment = await this.razorpayProvider.fetchPayment(rpPaymentId);

    if (payment.order_id !== order.razorpayOrderId) {
      this.logger.warn(
        `Security alert: Payment ${rpPaymentId} order_id mismatch for order #${order.orderNumber}.`,
      );
      throw new BadRequestException("Payment does not belong to this Razorpay order.");
    }
    if (payment.currency !== "INR") {
      this.logger.warn(
        `Security alert: Payment currency mismatch for order #${order.orderNumber}: expected INR, received ${payment.currency}.`,
      );
      throw new BadRequestException("Payment currency mismatch.");
    }
    if (payment.amount !== order.totalPaise) {
      this.logger.warn(
        `Security alert: Payment amount mismatch for order #${order.orderNumber}: expected ${order.totalPaise} paise, received ${payment.amount} paise.`,
      );
      throw new BadRequestException("Payment amount mismatch.");
    }

    if (payment.status === "failed") {
      order.paymentStatus = OrderPaymentStatus.FAILED;
      order.razorpayPaymentId = payment.id;
      order.paymentFailureReason =
        payment.error_description || payment.error_code || "Payment failed at gateway.";
      await order.save();
      throw new BadRequestException(order.paymentFailureReason);
    }

    if (payment.status === "authorized") {
      order.paymentAuthorizedAt = order.paymentAuthorizedAt ?? new Date();
      payment = await this.razorpayProvider.capturePayment(payment.id, order.totalPaise, "INR");
      if (payment.currency !== "INR" || payment.amount !== order.totalPaise) {
        this.logger.warn(
          `Security alert: Captured payment mismatch for order #${order.orderNumber}: expected ${order.totalPaise} INR, received ${payment.amount} ${payment.currency}.`,
        );
        throw new BadRequestException("Captured payment amount or currency mismatch.");
      }
    }

    if (payment.status !== "captured") {
      throw new ConflictException(
        `Payment ${payment.id} is not captured yet (status: ${payment.status}).`,
      );
    }

    const updated = await this.markOrderPaid(
      order,
      payment,
      "CUSTOMER",
      customerId,
      "Payment verified and captured via Razorpay checkout.",
    );

    if (
      updated.status === OrderLifecycleStatus.CANCELLED &&
      updated.paymentStatus === OrderPaymentStatus.REFUND_PENDING
    ) {
      throw new ConflictException({
        statusCode: 409,
        code: "STORE_CLOSED_PAYMENT_CAPTURED",
        error: "STORE_CLOSED_PAYMENT_CAPTURED",
        message:
          "House Of Munch closed before your payment completed. Your captured payment has been preserved and marked for refund.",
        orderNumber: updated.orderNumber,
      });
    }

    return {
      verified: true,
      alreadyVerified: false,
      order: this.ordersService.toView(updated),
    };
  }

  async handleWebhook(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
    payload: RazorpayWebhookPayloadShape,
    webhookEventIdHeader?: string,
  ): Promise<RazorpayWebhookAckView> {
    const signatureValid = this.razorpayProvider.verifyWebhookSignature(
      rawBody ?? Buffer.alloc(0),
      signatureHeader ?? "",
    );

    if (!signatureValid) {
      this.logger.warn(
        "Security alert: Rejected Razorpay webhook with invalid or missing signature.",
      );
      throw new UnauthorizedException("Invalid Razorpay webhook signature.");
    }

    const eventModel = this.requireWebhookEventModel();
    const eventName =
      typeof payload.event === "string" && payload.event.trim() ? payload.event.trim() : "unknown";
    const eventId = this.resolveWebhookEventId(rawBody, payload, webhookEventIdHeader);

    const paymentEntity = payload.payload?.payment?.entity;
    const refundEntity = payload.payload?.refund?.entity;

    let eventRecord: PaymentWebhookEventDocument;
    try {
      eventRecord = await eventModel.create({
        eventId,
        event: eventName,
        ...(paymentEntity?.order_id ? { razorpayOrderId: paymentEntity.order_id } : {}),
        ...(paymentEntity?.id
          ? { razorpayPaymentId: paymentEntity.id }
          : refundEntity?.payment_id
            ? { razorpayPaymentId: refundEntity.payment_id }
            : {}),
        ...(refundEntity?.id ? { razorpayRefundId: refundEntity.id } : {}),
        status: "PROCESSED",
        processedAt: new Date(),
      });
    } catch (err) {
      if (isMongoDuplicateError(err)) {
        return {
          received: true,
          duplicate: true,
          eventId,
          event: eventName,
          outcome: "DUPLICATE",
        };
      }
      throw err;
    }

    const outcome = await this.processWebhookEvent(eventName, payload, eventRecord);
    return {
      received: true,
      duplicate: false,
      eventId,
      event: eventName,
      outcome,
    };
  }

  async getAdminOrderPayment(idOrNumber: string): Promise<OrderView> {
    const order = await this.resolveOrder(idOrNumber);
    return this.ordersService.toView(order);
  }

  async initiateAdminRefund(
    idOrNumber: string,
    dto: InitiateRefundDto,
    actor: AuthenticatedUser,
  ): Promise<OrderView> {
    const order = await this.resolveOrder(idOrNumber);

    if (order.paymentStatus === OrderPaymentStatus.REFUNDED || order.refundStatus === "processed") {
      throw new ConflictException(`Order #${order.orderNumber} has already been refunded.`);
    }

    if (order.razorpayRefundId && order.refundStatus === "pending") {
      return this.ordersService.toView(order);
    }

    if (
      order.status !== OrderLifecycleStatus.CANCELLED &&
      order.status !== OrderLifecycleStatus.REJECTED
    ) {
      throw new ConflictException(
        `Refunds can only be initiated for CANCELLED or REJECTED orders (current status: ${order.status}).`,
      );
    }

    if (
      order.paymentStatus !== OrderPaymentStatus.PAID &&
      order.paymentStatus !== OrderPaymentStatus.REFUND_PENDING
    ) {
      throw new ConflictException(
        `Order #${order.orderNumber} does not have a paid payment eligible for refund (paymentStatus: ${order.paymentStatus}).`,
      );
    }

    if (!order.razorpayPaymentId) {
      throw new ConflictException(
        `Order #${order.orderNumber} is missing a Razorpay payment ID for refund.`,
      );
    }

    const refund = await this.razorpayProvider.createRefund(order.razorpayPaymentId, {
      amountPaise: order.totalPaise,
      receipt: order.orderNumber,
      notes: {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        ...(dto.reason?.trim() ? { reason: dto.reason.trim() } : {}),
      },
    });

    if (refund.currency !== "INR" || refund.amount !== order.totalPaise) {
      this.logger.warn(
        `Security alert: Refund response mismatch for order #${order.orderNumber}: expected ${order.totalPaise} INR, received ${refund.amount} ${refund.currency}.`,
      );
      throw new ConflictException("Refund amount or currency mismatch from gateway.");
    }

    const now = new Date();
    order.razorpayRefundId = refund.id;
    order.refundAmountPaise = refund.amount;
    order.refundStatus = refund.status;

    if (refund.status === "processed") {
      order.paymentStatus = OrderPaymentStatus.REFUNDED;
      order.refundedAt = now;
    } else {
      order.paymentStatus = OrderPaymentStatus.REFUND_PENDING;
    }

    order.statusHistory = [
      ...(order.statusHistory ?? []),
      {
        status: order.status,
        changedAt: now,
        actorId: actor.id,
        actorRole: actor.role,
        note: `Razorpay refund ${refund.id} initiated (status: ${refund.status}).`,
      },
    ];

    const saved = await order.save();
    const view = this.ordersService.toView(saved);
    this.publishPaymentSideEffects(
      "order:updated",
      view,
      refund.status === "processed" ? "REFUND_PROCESSED" : "REFUND_INITIATED",
      {
        dedupeKeySuffix: refund.id,
        refundId: refund.id,
        refundAmountPaise: refund.amount,
      },
    );
    return view;
  }

  private resolveWebhookEventId(
    rawBody: Buffer | undefined,
    payload: RazorpayWebhookPayloadShape,
    headerEventId?: string,
  ): string {
    if (headerEventId?.trim()) {
      return headerEventId.trim();
    }
    if (typeof payload.id === "string" && payload.id.trim()) {
      return payload.id.trim();
    }
    const digest = createHash("sha256")
      .update(rawBody ?? Buffer.alloc(0))
      .digest("hex");
    return `sha256:${digest}`;
  }

  private async markWebhookOutcome(
    eventRecord: PaymentWebhookEventDocument,
    status: "PROCESSED" | "IGNORED" | "REJECTED",
    note?: string,
  ): Promise<"PROCESSED" | "IGNORED" | "REJECTED"> {
    eventRecord.status = status;
    if (note) {
      eventRecord.note = note;
    }
    await eventRecord.save();
    return status;
  }

  private async processWebhookEvent(
    eventName: string,
    payload: RazorpayWebhookPayloadShape,
    eventRecord: PaymentWebhookEventDocument,
  ): Promise<"PROCESSED" | "IGNORED" | "REJECTED"> {
    if (
      eventName === "payment.authorized" ||
      eventName === "payment.captured" ||
      eventName === "payment.failed"
    ) {
      return this.handlePaymentWebhookEvent(
        eventName,
        payload.payload?.payment?.entity,
        eventRecord,
      );
    }

    if (
      eventName === "refund.created" ||
      eventName === "refund.processed" ||
      eventName === "refund.failed"
    ) {
      return this.handleRefundWebhookEvent(eventName, payload.payload?.refund?.entity, eventRecord);
    }

    return this.markWebhookOutcome(eventRecord, "IGNORED", `Unhandled event type: ${eventName}`);
  }

  private async handlePaymentWebhookEvent(
    eventName: "payment.authorized" | "payment.captured" | "payment.failed",
    payment: RazorpayPaymentEntity | undefined,
    eventRecord: PaymentWebhookEventDocument,
  ): Promise<"PROCESSED" | "IGNORED" | "REJECTED"> {
    if (
      !payment ||
      typeof payment.order_id !== "string" ||
      typeof payment.id !== "string" ||
      !payment.order_id.trim() ||
      !payment.id.trim()
    ) {
      return this.markWebhookOutcome(eventRecord, "IGNORED", "Missing payment entity identifiers.");
    }

    const rpOrderId = payment.order_id.trim();
    const rpPaymentId = payment.id.trim();

    const orderModel = this.requireOrderModel();
    const order = await orderModel.findOne({ razorpayOrderId: rpOrderId }).exec();
    if (!order) {
      return this.markWebhookOutcome(
        eventRecord,
        "IGNORED",
        `No matching order found for razorpayOrderId ${rpOrderId}.`,
      );
    }

    if (payment.currency !== "INR" || payment.amount !== order.totalPaise) {
      this.logger.warn(
        `Security alert: Webhook ${eventName} mismatch for order #${order.orderNumber}: expected ${order.totalPaise} INR, received ${payment.amount} ${payment.currency}.`,
      );
      return this.markWebhookOutcome(
        eventRecord,
        "REJECTED",
        `Amount/currency mismatch: expected ${order.totalPaise} INR, got ${payment.amount} ${payment.currency}.`,
      );
    }

    if (eventName === "payment.authorized") {
      if (
        order.status === OrderLifecycleStatus.PENDING_PAYMENT &&
        order.paymentStatus !== OrderPaymentStatus.PAID
      ) {
        order.paymentAuthorizedAt = order.paymentAuthorizedAt ?? new Date();
        order.razorpayPaymentId = order.razorpayPaymentId ?? rpPaymentId;
        if (typeof payment.method === "string" && payment.method) {
          order.paymentMethod = payment.method;
        }
        await order.save();
        return this.markWebhookOutcome(eventRecord, "PROCESSED", "Payment authorization recorded.");
      }
      return this.markWebhookOutcome(
        eventRecord,
        "IGNORED",
        `Order #${order.orderNumber} not in PENDING_PAYMENT awaiting authorization.`,
      );
    }

    if (eventName === "payment.captured") {
      if (order.paymentStatus === OrderPaymentStatus.PAID) {
        if (order.razorpayPaymentId && order.razorpayPaymentId !== rpPaymentId) {
          this.logger.warn(
            `Security alert: Duplicate capture webhook with different payment ID ${rpPaymentId} ignored for paid order #${order.orderNumber}.`,
          );
          return this.markWebhookOutcome(
            eventRecord,
            "IGNORED",
            "Order already paid under a different payment ID.",
          );
        }
        return this.markWebhookOutcome(eventRecord, "PROCESSED", "Order already marked PAID.");
      }

      if (order.status !== OrderLifecycleStatus.PENDING_PAYMENT) {
        return this.markWebhookOutcome(
          eventRecord,
          "IGNORED",
          `Order #${order.orderNumber} is in terminal/non-pending status ${order.status}.`,
        );
      }

      await this.markOrderPaid(
        order,
        payment,
        "WEBHOOK",
        "razorpay-webhook",
        "Payment confirmed via Razorpay payment.captured webhook.",
      );
      return this.markWebhookOutcome(eventRecord, "PROCESSED", "Order confirmed and marked PAID.");
    }

    // payment.failed
    if (order.paymentStatus === OrderPaymentStatus.PAID) {
      return this.markWebhookOutcome(
        eventRecord,
        "IGNORED",
        `Order #${order.orderNumber} is already PAID; late payment.failed ignored.`,
      );
    }

    if (order.status === OrderLifecycleStatus.PENDING_PAYMENT) {
      order.paymentStatus = OrderPaymentStatus.FAILED;
      order.razorpayPaymentId = payment.id;
      if (payment.method) {
        order.paymentMethod = payment.method;
      }
      order.paymentFailureReason =
        payment.error_description || payment.error_code || "Payment failed at gateway.";
      await order.save();
      return this.markWebhookOutcome(eventRecord, "PROCESSED", "Payment failure recorded.");
    }

    return this.markWebhookOutcome(
      eventRecord,
      "IGNORED",
      `Order #${order.orderNumber} is in status ${order.status}; failure ignored.`,
    );
  }

  private async handleRefundWebhookEvent(
    eventName: "refund.created" | "refund.processed" | "refund.failed",
    refund: WebhookRefundEntity | undefined,
    eventRecord: PaymentWebhookEventDocument,
  ): Promise<"PROCESSED" | "IGNORED" | "REJECTED"> {
    if (
      !refund ||
      typeof refund.id !== "string" ||
      typeof refund.payment_id !== "string" ||
      !refund.id.trim() ||
      !refund.payment_id.trim()
    ) {
      return this.markWebhookOutcome(eventRecord, "IGNORED", "Missing refund entity identifiers.");
    }

    const rpRefundId = refund.id.trim();
    const rpPaymentId = refund.payment_id.trim();

    const orderModel = this.requireOrderModel();
    const order = await orderModel.findOne({ razorpayPaymentId: rpPaymentId }).exec();
    if (!order) {
      return this.markWebhookOutcome(
        eventRecord,
        "IGNORED",
        `No order found for razorpayPaymentId ${rpPaymentId}.`,
      );
    }

    if (
      refund.currency !== "INR" ||
      !Number.isInteger(refund.amount) ||
      refund.amount <= 0 ||
      refund.amount > order.totalPaise
    ) {
      this.logger.warn(
        `Security alert: Webhook ${eventName} mismatch for order #${order.orderNumber}: refund=${refund.amount} ${refund.currency}, orderTotal=${order.totalPaise}.`,
      );
      return this.markWebhookOutcome(
        eventRecord,
        "REJECTED",
        `Refund amount/currency mismatch: ${refund.amount} ${refund.currency}.`,
      );
    }

    if (order.paymentStatus === OrderPaymentStatus.REFUNDED && eventName !== "refund.processed") {
      return this.markWebhookOutcome(
        eventRecord,
        "IGNORED",
        `Order #${order.orderNumber} already REFUNDED.`,
      );
    }

    const now = new Date();
    order.razorpayRefundId = rpRefundId;
    order.refundAmountPaise = refund.amount;

    if (eventName === "refund.created") {
      order.refundStatus = refund.status || "pending";
      order.paymentStatus = OrderPaymentStatus.REFUND_PENDING;
      await order.save();
      return this.markWebhookOutcome(eventRecord, "PROCESSED", "Refund creation reconciled.");
    }

    if (eventName === "refund.processed") {
      const alreadyRefunded = order.paymentStatus === OrderPaymentStatus.REFUNDED;
      order.refundStatus = "processed";
      order.paymentStatus = OrderPaymentStatus.REFUNDED;
      order.refundedAt = order.refundedAt ?? now;
      if (!alreadyRefunded) {
        order.statusHistory = [
          ...(order.statusHistory ?? []),
          {
            status: order.status,
            changedAt: now,
            actorId: "razorpay-webhook",
            actorRole: "WEBHOOK",
            note: `Refund ${rpRefundId} processed via Razorpay webhook.`,
          },
        ];
      }
      const saved = await order.save();
      this.publishPaymentSideEffects(
        "order:updated",
        this.ordersService.toView(saved),
        "REFUND_PROCESSED",
        {
          dedupeKeySuffix: rpRefundId,
          refundId: rpRefundId,
          refundAmountPaise: refund.amount,
        },
      );
      return this.markWebhookOutcome(eventRecord, "PROCESSED", "Refund marked PROCESSED/REFUNDED.");
    }

    // refund.failed
    order.refundStatus = "failed";
    order.paymentStatus = OrderPaymentStatus.REFUND_PENDING;
    order.statusHistory = [
      ...(order.statusHistory ?? []),
      {
        status: order.status,
        changedAt: now,
        actorId: "razorpay-webhook",
        actorRole: "WEBHOOK",
        note: `Refund ${rpRefundId} failed via Razorpay webhook; remains REFUND_PENDING.`,
      },
    ];
    const saved = await order.save();
    this.publishPaymentSideEffects(
      "order:updated",
      this.ordersService.toView(saved),
      "REFUND_FAILED",
      {
        dedupeKeySuffix: rpRefundId,
        refundId: rpRefundId,
        refundAmountPaise: refund.amount,
      },
    );
    return this.markWebhookOutcome(eventRecord, "PROCESSED", "Refund failure reconciled.");
  }

  private async markOrderPaid(
    order: OrderDocument,
    payment: RazorpayPaymentEntity,
    actorRole: string,
    actorId: string,
    note: string,
  ): Promise<OrderDocument> {
    if (order.paymentStatus === OrderPaymentStatus.PAID) {
      return order;
    }

    const now = new Date();
    const orderModel = this.requireOrderModel();
    const availability = this.storeAvailabilityService
      ? await this.storeAvailabilityService.getAvailability(now)
      : null;

    if (availability && !availability.storeOpen) {
      const raceHistory = [
        ...(order.statusHistory ?? []),
        {
          status: OrderLifecycleStatus.CANCELLED,
          changedAt: now,
          actorId: "SYSTEM",
          actorRole: "SYSTEM",
          note: "Store closed before payment completed. Captured payment preserved for refund.",
        },
      ];

      const raceUpdated = await orderModel
        .findOneAndUpdate(
          {
            _id: order._id,
            status: OrderLifecycleStatus.PENDING_PAYMENT,
            paymentStatus: { $ne: OrderPaymentStatus.PAID },
          },
          {
            $set: {
              status: OrderLifecycleStatus.CANCELLED,
              paymentStatus: OrderPaymentStatus.REFUND_PENDING,
              razorpayPaymentId: payment.id,
              ...(payment.method ? { paymentMethod: payment.method } : {}),
              paymentCapturedAt: order.paymentCapturedAt ?? now,
              paymentFailureReason: undefined,
              cancelledAt: now,
              cancelledBy: "SYSTEM",
              cancellationReason:
                "Store closed before payment completed. Captured payment preserved for refund.",
              statusHistory: raceHistory,
            },
          },
          { new: true },
        )
        .exec();

      if (raceUpdated) {
        this.logger.warn(
          `Closing-race payment ${payment.id} captured for order #${raceUpdated.orderNumber} while store is closed; marked CANCELLED / REFUND_PENDING for safe reconciliation.`,
        );
        const raceView = this.ordersService.toView(raceUpdated);
        this.publishPaymentSideEffects("order:updated", raceView, "REFUND_INITIATED", {
          refundAmountPaise: raceUpdated.totalPaise,
        });
        return raceUpdated;
      }
    }

    const nextHistory = [
      ...(order.statusHistory ?? []),
      {
        status: OrderLifecycleStatus.PENDING_ACCEPTANCE,
        changedAt: now,
        actorId,
        actorRole,
        note,
      },
    ];

    const updated = await orderModel
      .findOneAndUpdate(
        {
          _id: order._id,
          status: OrderLifecycleStatus.PENDING_PAYMENT,
          paymentStatus: { $ne: OrderPaymentStatus.PAID },
        },
        {
          $set: {
            status: OrderLifecycleStatus.PENDING_ACCEPTANCE,
            paymentStatus: OrderPaymentStatus.PAID,
            razorpayPaymentId: payment.id,
            ...(payment.method ? { paymentMethod: payment.method } : {}),
            paymentCapturedAt: order.paymentCapturedAt ?? now,
            paymentFailureReason: undefined,
            statusHistory: nextHistory,
          },
        },
        { new: true },
      )
      .exec();

    if (!updated) {
      const refreshed = await orderModel.findById(String(order._id)).exec();
      if (refreshed?.paymentStatus === OrderPaymentStatus.PAID) {
        return refreshed;
      }
      throw new ConflictException(
        `Order #${order.orderNumber} is no longer eligible for payment confirmation.`,
      );
    }

    await this.cartService.clearCart(String(updated.customerId));
    const view = this.ordersService.toView(updated);
    this.publishPaymentSideEffects("order:confirmed", view, "PAYMENT_CONFIRMED");
    return updated;
  }
}
