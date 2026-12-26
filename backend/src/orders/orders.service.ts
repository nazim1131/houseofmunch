import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import * as crypto from "node:crypto";
import { Model, Types } from "mongoose";
import { AuthenticatedUser } from "../auth/decorators/auth.decorators";
import { CartService } from "../cart/cart.service";
import { AccountStatus } from "../common/enums/role.enum";
import { isObjectIdString } from "../common/utils/menu.util";
import { normalizePhoneNumber } from "../common/utils/phone.util";
import { NotificationDispatcherService } from "../notifications/notification-dispatcher.service";
import type { OrderNotificationEventType } from "../notifications/schemas/notification-log.schema";
import { paiseToRupees, PricingService, ServerPriceQuote } from "../pricing/pricing.service";
import { OrdersRealtimeService } from "../realtime/orders-realtime.service";
import { SettingsService } from "../settings/settings.service";
import { StoreAvailabilityService } from "../settings/store-availability.service";
import { UsersService } from "../users/users.service";
import { computeEstimatedReadyAt, serializeOrderPrepTiming } from "./utils/order-timing.util";
import {
  CheckoutItemInputDto,
  CreateCheckoutOrderDto,
  ListOrdersQueryDto,
  UpdateManualDeliveryDto,
  UpdateOrderStatusDto,
} from "./dto/order.dto";
import {
  ALLOWED_ORDER_TRANSITIONS,
  canCustomerCancelOrder,
  mapOrderDisplayStatus,
  OrderLifecycleStatus,
  OrderPaymentStatus,
} from "./enums/order.enum";
import { Order, OrderDocument, OrderLineItemSnapshot } from "./schemas/order.schema";
import {
  OrderAuditAction,
  OrderAuditLog,
  OrderAuditLogDocument,
} from "./schemas/order-audit-log.schema";

const ACTIVE_ORDER_STATUSES = [
  OrderLifecycleStatus.PENDING_PAYMENT,
  OrderLifecycleStatus.PENDING_ACCEPTANCE,
  OrderLifecycleStatus.CONFIRMED,
  OrderLifecycleStatus.PREPARING,
  OrderLifecycleStatus.READY,
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface OrderView {
  _id: string;
  id: string;
  orderNumber: string;
  customerId: string;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
  delivery: {
    address: string;
    landmark: string;
    contact: string;
    latitude?: number;
    longitude?: number;
    formattedAddress?: string;
    mapPinLabel?: string;
    deliveryInstructions?: string;
  };
  manualDispatch: {
    booked: boolean;
    partnerLabel?: string;
    trackingReference?: string;
    notes?: string;
    updatedAt?: string;
  };
  items: Array<{
    productId: string;
    productSlug: string;
    name: string;
    veg: boolean;
    quantity: number;
    unitBasePricePaise: number;
    unitAddOnsPricePaise: number;
    unitPricePaise: number;
    lineTotalPaise: number;
    unitPrice: number;
    lineTotal: number;
    note: string;
    addOns: Array<{
      optionId: string;
      groupId: string;
      groupName: string;
      name: string;
      shortName?: string;
      pricePaise: number;
      price: number;
    }>;
  }>;
  currency: "INR";
  itemsSubtotalPaise: number;
  addOnsSubtotalPaise: number;
  subtotalPaise: number;
  deliveryFeePaise: number;
  taxTotalPaise: number;
  totalPaise: number;
  itemsSubtotal: number;
  addOnsSubtotal: number;
  subtotal: number;
  deliveryFee: number;
  taxTotal: number;
  total: number;
  taxLines: Array<{
    id: string;
    label: string;
    shortLabel: string;
    ratePercent: number;
    amountPaise: number;
    amount: number;
  }>;
  orderNotes: string;
  prepMinutes: number;
  prepExtensionMinutes: number;
  preparingAt?: string;
  estimatedReadyAt?: string;
  readyAt?: string;
  serverTime?: string;
  status: OrderLifecycleStatus;
  displayStatus: string;
  paymentStatus: OrderPaymentStatus;
  canCancel: boolean;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  paymentMethod?: string;
  paymentFailureReason?: string;
  razorpayRefundId?: string;
  refundAmountPaise?: number;
  refundStatus?: string;
  refundedAt?: string;
  cancellationReason?: string;
  cancelledBy?: string;
  rejectionReason?: string;
  isArchived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archivedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderArchiveResult {
  archived: boolean;
  alreadyArchived?: boolean;
  alreadyRestored?: boolean;
  order: OrderView;
}

export interface PaginatedOrdersView {
  items: OrderView[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const MAX_PREP_EXTENSION_MINUTES = 10;

function isMongoDuplicateError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}

function generateOrderNumber(): string {
  const randomCode = crypto.randomBytes(3).toString("hex").toUpperCase();
  const timeSuffix = String(Date.now()).slice(-4);
  return `HOM-${timeSuffix}${randomCode}`;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @Optional()
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument> | null,
    private readonly cartService: CartService,
    private readonly pricingService: PricingService,
    private readonly usersService: UsersService,
    @Optional()
    private readonly notificationDispatcher?: NotificationDispatcherService,
    @Optional()
    private readonly realtimeService?: OrdersRealtimeService,
    @Optional()
    private readonly settingsService?: SettingsService,
    @Optional()
    @InjectModel(OrderAuditLog.name)
    private readonly orderAuditLogModel?: Model<OrderAuditLogDocument> | null,
    @Optional()
    private readonly storeAvailabilityService?: StoreAvailabilityService,
  ) {}

  private computePrepReadyAt(
    preparingAt: Date,
    prepMinutes: number,
    prepExtensionMinutes: number,
  ): Date {
    return computeEstimatedReadyAt(preparingAt, prepMinutes, prepExtensionMinutes);
  }

  private async resolveMaxPrepExtensionMinutes(): Promise<number> {
    if (!this.settingsService) {
      return MAX_PREP_EXTENSION_MINUTES;
    }
    try {
      const settings = await this.settingsService.getAdminSettings();
      const configured = settings?.maxPrepExtensionMinutes;
      if (typeof configured === "number" && Number.isFinite(configured)) {
        return Math.min(MAX_PREP_EXTENSION_MINUTES, Math.max(1, Math.round(configured)));
      }
    } catch {
      // Fallback safely to default cap if settings cannot be queried.
    }
    return MAX_PREP_EXTENSION_MINUTES;
  }

  private publishOrderSideEffects(
    realtimeEvent: "order:created" | "order:updated",
    view: OrderView,
    notificationEvent?: OrderNotificationEventType,
    reason?: string,
  ): void {
    try {
      this.realtimeService?.emitOrderEvent(realtimeEvent, view);
    } catch {
      this.logger.warn(`Realtime emit failed for order #${view.orderNumber}.`);
    }

    if (notificationEvent && this.notificationDispatcher) {
      void this.notificationDispatcher
        .dispatchOrderEvent({
          eventType: notificationEvent,
          order: view,
          meta: reason ? { reason } : undefined,
        })
        .catch(() => {
          this.logger.warn(
            `Notification dispatch failed for order #${view.orderNumber} (${notificationEvent}).`,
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

  toView(doc: OrderDocument): OrderView {
    const prepTiming = serializeOrderPrepTiming(doc);

    return {
      _id: String(doc._id),
      id: doc.orderNumber,
      orderNumber: doc.orderNumber,
      customerId: String(doc.customerId),
      customer: {
        name: doc.customer.name,
        email: doc.customer.email,
        phone: doc.customer.phone,
      },
      delivery: {
        address: doc.delivery.address,
        landmark: doc.delivery.landmark ?? "",
        contact: doc.delivery.contact,
        ...(doc.delivery.latitude !== undefined ? { latitude: doc.delivery.latitude } : {}),
        ...(doc.delivery.longitude !== undefined ? { longitude: doc.delivery.longitude } : {}),
        ...(doc.delivery.formattedAddress
          ? { formattedAddress: doc.delivery.formattedAddress }
          : {}),
        ...(doc.delivery.mapPinLabel ? { mapPinLabel: doc.delivery.mapPinLabel } : {}),
        ...(doc.delivery.deliveryInstructions
          ? { deliveryInstructions: doc.delivery.deliveryInstructions }
          : {}),
      },
      manualDispatch: {
        booked: Boolean(doc.manualDispatch?.booked),
        ...(doc.manualDispatch?.partnerLabel
          ? { partnerLabel: doc.manualDispatch.partnerLabel }
          : {}),
        ...(doc.manualDispatch?.trackingReference
          ? { trackingReference: doc.manualDispatch.trackingReference }
          : {}),
        ...(doc.manualDispatch?.notes ? { notes: doc.manualDispatch.notes } : {}),
        ...(doc.manualDispatch?.updatedAt
          ? { updatedAt: new Date(doc.manualDispatch.updatedAt).toISOString() }
          : {}),
      },
      items: (doc.items ?? []).map((item) => ({
        productId: item.productId,
        productSlug: item.productSlug,
        name: item.name,
        veg: Boolean(item.veg),
        quantity: item.quantity,
        unitBasePricePaise: item.unitBasePricePaise,
        unitAddOnsPricePaise: item.unitAddOnsPricePaise,
        unitPricePaise: item.unitPricePaise,
        lineTotalPaise: item.lineTotalPaise,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        note: item.note,
        addOns: (item.addOns ?? []).map((a) => ({
          optionId: a.optionId,
          groupId: a.groupId,
          groupName: a.groupName,
          name: a.name,
          ...(a.shortName ? { shortName: a.shortName } : {}),
          pricePaise: a.pricePaise,
          price: a.price,
        })),
      })),
      currency: "INR",
      itemsSubtotalPaise: doc.itemsSubtotalPaise,
      addOnsSubtotalPaise: doc.addOnsSubtotalPaise,
      subtotalPaise: doc.subtotalPaise,
      deliveryFeePaise: doc.deliveryFeePaise ?? 0,
      taxTotalPaise: doc.taxTotalPaise,
      totalPaise: doc.totalPaise,
      itemsSubtotal: doc.itemsSubtotal,
      addOnsSubtotal: doc.addOnsSubtotal,
      subtotal: doc.subtotal,
      deliveryFee: doc.deliveryFee ?? 0,
      taxTotal: doc.taxTotal,
      total: doc.total,
      taxLines: (doc.taxLines ?? []).map((line) => ({
        id: line.id,
        label: line.label,
        shortLabel: line.shortLabel,
        ratePercent: line.ratePercent,
        amountPaise: line.amountPaise,
        amount: line.amount,
      })),
      orderNotes: doc.orderNotes ?? "",
      prepMinutes: doc.prepMinutes ?? 15,
      prepExtensionMinutes: doc.prepExtensionMinutes ?? 0,
      ...prepTiming,
      status: doc.status,
      displayStatus: mapOrderDisplayStatus(doc.status),
      paymentStatus: doc.paymentStatus,
      canCancel: canCustomerCancelOrder(doc.status),
      ...(doc.razorpayOrderId ? { razorpayOrderId: doc.razorpayOrderId } : {}),
      ...(doc.razorpayPaymentId ? { razorpayPaymentId: doc.razorpayPaymentId } : {}),
      ...(doc.paymentMethod ? { paymentMethod: doc.paymentMethod } : {}),
      ...(doc.paymentFailureReason ? { paymentFailureReason: doc.paymentFailureReason } : {}),
      ...(doc.razorpayRefundId ? { razorpayRefundId: doc.razorpayRefundId } : {}),
      ...(doc.refundAmountPaise !== undefined ? { refundAmountPaise: doc.refundAmountPaise } : {}),
      ...(doc.refundStatus ? { refundStatus: doc.refundStatus } : {}),
      ...(doc.refundedAt ? { refundedAt: new Date(doc.refundedAt).toISOString() } : {}),
      ...(doc.cancellationReason ? { cancellationReason: doc.cancellationReason } : {}),
      ...(doc.cancelledBy ? { cancelledBy: doc.cancelledBy } : {}),
      ...(doc.rejectionReason ? { rejectionReason: doc.rejectionReason } : {}),
      isArchived: Boolean(doc.isArchived),
      ...(doc.archivedAt ? { archivedAt: new Date(doc.archivedAt).toISOString() } : {}),
      ...(doc.archivedBy ? { archivedBy: doc.archivedBy } : {}),
      ...(doc.archivedByName ? { archivedByName: doc.archivedByName } : {}),
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    };
  }

  private async resolveItemInputs(
    customerId: string,
    explicitItems?: CheckoutItemInputDto[],
  ): Promise<Array<{ productId: string; addOnIds: string[]; quantity: number }>> {
    if (explicitItems && explicitItems.length > 0) {
      return explicitItems.map((entry) => ({
        productId: entry.productId,
        addOnIds: entry.addOnIds ?? [],
        quantity: entry.quantity,
      }));
    }

    const cartItems = await this.cartService.getRawCartItems(customerId);
    return cartItems.map((entry) => ({
      productId: String(entry.productId),
      addOnIds: entry.addOnOptionIds.map(String),
      quantity: entry.quantity,
    }));
  }

  private async buildValidatedSnapshots(
    customerId: string,
    explicitItems?: CheckoutItemInputDto[],
  ): Promise<{
    snapshots: OrderLineItemSnapshot[];
    quote: ServerPriceQuote;
    prepMinutes: number;
  }> {
    const rawItems = await this.resolveItemInputs(customerId, explicitItems);
    if (rawItems.length === 0) {
      throw new BadRequestException("Cannot proceed with checkout while cart is empty.");
    }

    const snapshots: OrderLineItemSnapshot[] = [];
    let itemsSubtotalPaise = 0;
    let addOnsSubtotalPaise = 0;
    let maxPrepMinutes = 15;

    for (const raw of rawItems) {
      if (!Number.isInteger(raw.quantity) || raw.quantity < 1 || raw.quantity > 50) {
        throw new BadRequestException("Item quantity must be between 1 and 50.");
      }

      const validated = await this.cartService.validateOrderableProductAndAddOns(
        raw.productId,
        raw.addOnIds,
      );

      const lineTotalPaise = validated.unitPricePaise * raw.quantity;
      itemsSubtotalPaise += validated.unitBasePricePaise * raw.quantity;
      addOnsSubtotalPaise += validated.unitAddOnsPricePaise * raw.quantity;
      maxPrepMinutes = Math.max(maxPrepMinutes, validated.product.prepMinutes ?? 15);

      snapshots.push({
        productId: String(validated.product._id),
        productSlug: validated.product.slug,
        name: validated.product.name,
        veg: Boolean(validated.product.veg),
        quantity: raw.quantity,
        unitBasePricePaise: validated.unitBasePricePaise,
        unitAddOnsPricePaise: validated.unitAddOnsPricePaise,
        unitPricePaise: validated.unitPricePaise,
        lineTotalPaise,
        unitPrice: paiseToRupees(validated.unitPricePaise),
        lineTotal: paiseToRupees(lineTotalPaise),
        note: validated.note,
        addOns: validated.selectedOptions.map((opt) => ({
          optionId: String(opt._id),
          groupId: String(opt.groupId),
          groupName: validated.groupNamesById.get(String(opt.groupId)) ?? "Add-on",
          name: opt.name,
          ...(opt.shortName ? { shortName: opt.shortName } : {}),
          pricePaise: opt.price !== null ? Math.round(opt.price * 100) : 0,
          price: opt.price ?? 0,
        })),
      });
    }

    const quote = await this.pricingService.quoteTotals(itemsSubtotalPaise, addOnsSubtotalPaise, {
      requireTaxConfig: true,
    });

    return { snapshots, quote, prepMinutes: maxPrepMinutes };
  }

  async quoteCheckout(
    customerId: string,
    explicitItems?: CheckoutItemInputDto[],
  ): Promise<{ items: OrderLineItemSnapshot[]; quote: ServerPriceQuote; prepMinutes: number }> {
    const { snapshots, quote, prepMinutes } = await this.buildValidatedSnapshots(
      customerId,
      explicitItems,
    );
    return { items: snapshots, quote, prepMinutes };
  }

  async createCheckoutOrder(
    customerId: string,
    dto: CreateCheckoutOrderDto,
    rawIdempotencyKey?: string,
  ): Promise<OrderView> {
    const model = this.requireOrderModel();
    const customerObjId = new Types.ObjectId(customerId);
    const idempotencyKey = rawIdempotencyKey?.trim()
      ? rawIdempotencyKey.trim().slice(0, 128)
      : undefined;

    if (idempotencyKey) {
      const existing = await model.findOne({ customerId: customerObjId, idempotencyKey }).exec();
      if (existing) {
        return this.toView(existing);
      }
    }

    await this.storeAvailabilityService?.assertStoreOpenOrThrow();

    const customerUser = await this.usersService.findById(customerId);
    if (!customerUser || customerUser.status !== AccountStatus.ACTIVE) {
      throw new BadRequestException("Authenticated customer account is not active.");
    }

    const hasLat = dto.address.latitude !== undefined;
    const hasLng = dto.address.longitude !== undefined;
    if (hasLat !== hasLng) {
      throw new BadRequestException("Both latitude and longitude must be provided together.");
    }
    if (
      hasLat &&
      hasLng &&
      (!Number.isFinite(dto.address.latitude) ||
        !Number.isFinite(dto.address.longitude) ||
        dto.address.latitude! < -90 ||
        dto.address.latitude! > 90 ||
        dto.address.longitude! < -180 ||
        dto.address.longitude! > 180)
    ) {
      throw new BadRequestException("Delivery coordinates are out of range.");
    }

    const normalizedContact = normalizePhoneNumber(dto.address.contact);
    const { snapshots, quote, prepMinutes } = await this.buildValidatedSnapshots(
      customerId,
      dto.items,
    );

    if (quote.taxTotalPaise === null || quote.totalPaise === null) {
      throw new ServiceUnavailableException("Tax calculation is unavailable.");
    }

    const now = new Date();
    const orderNumber = generateOrderNumber();

    try {
      const created = await model.create({
        orderNumber,
        customerId: customerObjId,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        customer: {
          name: customerUser.name,
          email: customerUser.email ?? "",
          phone: customerUser.phone ?? normalizedContact,
        },
        delivery: {
          address: dto.address.address.trim(),
          landmark: dto.address.landmark?.trim() ?? "",
          contact: normalizedContact,
          ...(hasLat && hasLng
            ? { latitude: dto.address.latitude, longitude: dto.address.longitude }
            : {}),
          ...(dto.address.formattedAddress?.trim()
            ? { formattedAddress: dto.address.formattedAddress.trim() }
            : {}),
          ...(dto.address.mapPinLabel?.trim()
            ? { mapPinLabel: dto.address.mapPinLabel.trim() }
            : {}),
          ...(dto.address.deliveryInstructions?.trim()
            ? { deliveryInstructions: dto.address.deliveryInstructions.trim() }
            : {}),
        },
        manualDispatch: { booked: false },
        items: snapshots,
        currency: "INR",
        itemsSubtotalPaise: quote.itemsSubtotalPaise,
        addOnsSubtotalPaise: quote.addOnsSubtotalPaise,
        subtotalPaise: quote.subtotalPaise,
        deliveryFeePaise: quote.deliveryFeePaise,
        taxTotalPaise: quote.taxTotalPaise,
        totalPaise: quote.totalPaise,
        itemsSubtotal: quote.itemsSubtotal,
        addOnsSubtotal: quote.addOnsSubtotal,
        subtotal: quote.subtotal,
        deliveryFee: quote.deliveryFee,
        taxTotal: quote.taxTotal ?? 0,
        total: quote.total ?? 0,
        taxLines: quote.taxLines,
        orderNotes: dto.orderNotes?.trim() ?? "",
        prepMinutes,
        prepExtensionMinutes: 0,
        status: OrderLifecycleStatus.PENDING_PAYMENT,
        paymentStatus: OrderPaymentStatus.PENDING,
        statusHistory: [
          {
            status: OrderLifecycleStatus.PENDING_PAYMENT,
            changedAt: now,
            actorId: customerId,
            actorRole: "CUSTOMER",
            note: "Order created awaiting Razorpay payment verification.",
          },
        ],
      });

      const view = this.toView(created);
      this.publishOrderSideEffects("order:created", view, "ORDER_CREATED");
      return view;
    } catch (err) {
      if (isMongoDuplicateError(err) && idempotencyKey) {
        const raced = await model.findOne({ customerId: customerObjId, idempotencyKey }).exec();
        if (raced) return this.toView(raced);
      }
      throw new InternalServerErrorException("Unable to create checkout order.");
    }
  }

  private async resolveOrder(
    idOrNumber: string,
    customerId?: string,
    options?: { excludeArchived?: boolean },
  ): Promise<OrderDocument> {
    const model = this.requireOrderModel();
    const trimmed = idOrNumber.trim();
    const baseFilter: Record<string, unknown> = isObjectIdString(trimmed)
      ? { _id: new Types.ObjectId(trimmed) }
      : { orderNumber: trimmed };
    if (customerId) {
      baseFilter.customerId = new Types.ObjectId(customerId);
    }
    if (options?.excludeArchived) {
      baseFilter.isArchived = { $ne: true };
    }

    const order = await model.findOne(baseFilter).exec();
    if (!order) {
      throw new NotFoundException("Order not found.");
    }
    return order;
  }

  private async recordOrderAudit(entry: {
    action: OrderAuditAction;
    order: Pick<OrderDocument, "_id" | "orderNumber" | "status" | "paymentStatus" | "totalPaise">;
    actor: AuthenticatedUser;
    summary: string;
  }): Promise<void> {
    this.logger.log(
      `[OrderAudit:${entry.action}] order=${entry.order.orderNumber} actor=${entry.actor.id} (${entry.actor.role}) ${entry.summary}`,
    );
    if (!this.orderAuditLogModel) return;
    await this.orderAuditLogModel.create({
      action: entry.action,
      orderId: String(entry.order._id),
      orderNumber: entry.order.orderNumber,
      actorId: entry.actor.id,
      actorName: entry.actor.name || "Owner Admin",
      actorRole: entry.actor.role,
      summary: entry.summary,
      details: {
        status: entry.order.status,
        paymentStatus: entry.order.paymentStatus,
        totalPaise: entry.order.totalPaise,
      },
    });
  }

  private async paginateOrders(
    baseFilter: Record<string, unknown>,
    query: ListOrdersQueryDto,
  ): Promise<PaginatedOrdersView> {
    const model = this.requireOrderModel();
    const filter: Record<string, unknown> = { ...baseFilter };
    if (query.status) {
      filter.status = query.status;
    }

    const rawSearch = (query.search ?? "").trim().replace(/^#/, "").slice(0, 80);
    if (rawSearch) {
      const searchRegex = new RegExp(escapeRegex(rawSearch), "i");
      const searchClause = {
        $or: [
          { orderNumber: searchRegex },
          { "customer.name": searchRegex },
          { "customer.phone": searchRegex },
          { "items.name": searchRegex },
        ],
      };
      if (Array.isArray(filter.$and)) {
        filter.$and = [...filter.$and, searchClause];
      } else if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, searchClause];
        delete filter.$or;
      } else {
        filter.$or = searchClause.$or;
      }
    }

    const parsedPage = Number(query.page ?? 1);
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;
    const parsedLimit = Number(query.limit ?? 20);
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit >= 1
        ? Math.min(100, Math.floor(parsedLimit))
        : 20;
    const skip = (page - 1) * limit;

    const [docs, total] = await Promise.all([
      model.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).exec(),
      model.countDocuments(filter).exec(),
    ]);

    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      items: docs.map((doc) => this.toView(doc)),
      total,
      page,
      limit,
      totalPages,
    };
  }

  async listCustomerOrders(
    customerId: string,
    query: ListOrdersQueryDto,
  ): Promise<PaginatedOrdersView> {
    return this.paginateOrders({ customerId: new Types.ObjectId(customerId) }, query);
  }

  async getCustomerOrder(customerId: string, idOrNumber: string): Promise<OrderView> {
    const doc = await this.resolveOrder(idOrNumber, customerId);
    return this.toView(doc);
  }

  async getCustomerCurrentOrder(customerId: string): Promise<OrderView | null> {
    const model = this.requireOrderModel();
    const docs = await model
      .find({
        customerId: new Types.ObjectId(customerId),
        status: { $in: ACTIVE_ORDER_STATUSES },
      })
      .sort({ createdAt: -1 })
      .limit(1)
      .exec();
    const active = docs[0];
    return active ? this.toView(active) : null;
  }

  async cancelCustomerOrder(
    customerId: string,
    idOrNumber: string,
    reason?: string,
  ): Promise<OrderView> {
    const doc = await this.resolveOrder(idOrNumber, customerId);
    if (!canCustomerCancelOrder(doc.status)) {
      throw new ConflictException(
        `Order #${doc.orderNumber} cannot be cancelled once status is ${doc.status}.`,
      );
    }

    const now = new Date();
    doc.status = OrderLifecycleStatus.CANCELLED;
    doc.cancelledBy = "CUSTOMER";
    doc.cancelledAt = now;
    if (reason?.trim()) {
      doc.cancellationReason = reason.trim();
    }
    if (doc.paymentStatus === OrderPaymentStatus.PAID) {
      doc.paymentStatus = OrderPaymentStatus.REFUND_PENDING;
    }
    doc.statusHistory = [
      ...(doc.statusHistory ?? []),
      {
        status: OrderLifecycleStatus.CANCELLED,
        changedAt: now,
        actorId: customerId,
        actorRole: "CUSTOMER",
        note: reason?.trim() || "Cancelled by customer before preparation started.",
      },
    ];

    const saved = await doc.save();
    const view = this.toView(saved);
    this.publishOrderSideEffects("order:updated", view, "ORDER_CANCELLED", reason);
    return view;
  }

  async listStaffOrders(
    query: ListOrdersQueryDto,
    options?: { allowArchived?: boolean },
  ): Promise<PaginatedOrdersView> {
    const showArchivedOnly = Boolean(options?.allowArchived && query.archived === true);
    return this.paginateOrders(
      showArchivedOnly ? { isArchived: true } : { isArchived: { $ne: true } },
      query,
    );
  }

  async getStaffOrder(
    idOrNumber: string,
    options?: { excludeArchived?: boolean },
  ): Promise<OrderView> {
    const doc = await this.resolveOrder(idOrNumber, undefined, options);
    return this.toView(doc);
  }

  async archiveOrder(orderId: string, actor: AuthenticatedUser): Promise<OrderArchiveResult> {
    const trimmed = orderId.trim();
    if (!isObjectIdString(trimmed)) {
      throw new BadRequestException("Invalid order ID.");
    }
    const model = this.requireOrderModel();
    const existing = await model.findOne({ _id: new Types.ObjectId(trimmed) }).exec();
    if (!existing) {
      throw new NotFoundException("Order not found.");
    }
    if (existing.isArchived) {
      return {
        archived: true,
        alreadyArchived: true,
        order: this.toView(existing),
      };
    }

    const now = new Date();
    const updated = await model
      .findOneAndUpdate(
        { _id: existing._id, isArchived: { $ne: true } },
        {
          $set: {
            isArchived: true,
            archivedAt: now,
            archivedBy: actor.id,
            archivedByName: actor.name || "Owner Admin",
          },
        },
        { new: true },
      )
      .exec();

    if (!updated) {
      const latest = await model.findOne({ _id: existing._id }).exec();
      if (!latest) {
        throw new NotFoundException("Order not found.");
      }
      return {
        archived: Boolean(latest.isArchived),
        alreadyArchived: true,
        order: this.toView(latest),
      };
    }

    await this.recordOrderAudit({
      action: "ARCHIVE",
      order: updated,
      actor,
      summary: `Archived order #${updated.orderNumber} from active Admin operations without altering financial records.`,
    });

    return {
      archived: true,
      alreadyArchived: false,
      order: this.toView(updated),
    };
  }

  async restoreOrder(orderId: string, actor: AuthenticatedUser): Promise<OrderArchiveResult> {
    const trimmed = orderId.trim();
    if (!isObjectIdString(trimmed)) {
      throw new BadRequestException("Invalid order ID.");
    }
    const model = this.requireOrderModel();
    const existing = await model.findOne({ _id: new Types.ObjectId(trimmed) }).exec();
    if (!existing) {
      throw new NotFoundException("Order not found.");
    }
    if (!existing.isArchived) {
      return {
        archived: false,
        alreadyRestored: true,
        order: this.toView(existing),
      };
    }

    const updated = await model
      .findOneAndUpdate(
        { _id: existing._id, isArchived: true },
        {
          $set: { isArchived: false },
          $unset: { archivedAt: 1, archivedBy: 1, archivedByName: 1 },
        },
        { new: true },
      )
      .exec();

    if (!updated) {
      const latest = await model.findOne({ _id: existing._id }).exec();
      if (!latest) {
        throw new NotFoundException("Order not found.");
      }
      return {
        archived: Boolean(latest.isArchived),
        alreadyRestored: !latest.isArchived,
        order: this.toView(latest),
      };
    }

    await this.recordOrderAudit({
      action: "RESTORE",
      order: updated,
      actor,
      summary: `Restored archived order #${updated.orderNumber} to active Admin operations.`,
    });

    return {
      archived: false,
      alreadyRestored: false,
      order: this.toView(updated),
    };
  }

  async listOrderAuditLogs(orderId?: string) {
    if (!this.orderAuditLogModel) return [];
    const filter = orderId ? { orderId: orderId.trim() } : {};
    return this.orderAuditLogModel.find(filter).sort({ createdAt: -1 }).limit(100).exec();
  }

  async transitionOrderStatus(
    idOrNumber: string,
    dto: UpdateOrderStatusDto,
    actor: AuthenticatedUser,
    options?: { excludeArchived?: boolean },
  ): Promise<OrderView> {
    const doc = await this.resolveOrder(idOrNumber, undefined, options);
    const previousStatus = doc.status;
    const allowed = ALLOWED_ORDER_TRANSITIONS[previousStatus] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid order state transition from ${previousStatus} to ${dto.status}.`,
      );
    }

    const now = new Date();
    const updateSet: Record<string, unknown> = {
      status: dto.status,
      statusHistory: [
        ...(doc.statusHistory ?? []),
        {
          status: dto.status,
          changedAt: now,
          actorId: actor.id,
          actorRole: actor.role,
          ...(dto.note?.trim() || dto.reason?.trim()
            ? { note: (dto.note?.trim() || dto.reason?.trim())! }
            : {}),
        },
      ],
    };

    if (dto.status === OrderLifecycleStatus.CONFIRMED) {
      updateSet.confirmedAt = doc.confirmedAt ?? now;
    }
    if (dto.status === OrderLifecycleStatus.PREPARING) {
      const startAt = doc.preparingAt ? new Date(doc.preparingAt) : now;
      updateSet.preparingAt = startAt;
      updateSet.estimatedReadyAt = this.computePrepReadyAt(
        startAt,
        doc.prepMinutes ?? 15,
        doc.prepExtensionMinutes ?? 0,
      );
    }
    if (dto.status === OrderLifecycleStatus.READY) {
      updateSet.readyAt = now;
    }
    if (dto.status === OrderLifecycleStatus.COMPLETED) {
      updateSet.completedAt = now;
    }
    if (dto.status === OrderLifecycleStatus.REJECTED) {
      updateSet.rejectedAt = now;
      if (dto.reason?.trim()) updateSet.rejectionReason = dto.reason.trim();
      if (doc.paymentStatus === OrderPaymentStatus.PAID) {
        updateSet.paymentStatus = OrderPaymentStatus.REFUND_PENDING;
      }
    }
    if (dto.status === OrderLifecycleStatus.CANCELLED) {
      updateSet.cancelledAt = now;
      updateSet.cancelledBy = actor.role;
      if (dto.reason?.trim()) updateSet.cancellationReason = dto.reason.trim();
      if (doc.paymentStatus === OrderPaymentStatus.PAID) {
        updateSet.paymentStatus = OrderPaymentStatus.REFUND_PENDING;
      }
    }

    const model = this.requireOrderModel();
    const saved = await model
      .findOneAndUpdate(
        { _id: doc._id, status: previousStatus },
        { $set: updateSet },
        { new: true },
      )
      .exec();
    if (!saved) {
      throw new ConflictException(
        `Order #${doc.orderNumber} was already transitioned by another action.`,
      );
    }

    const view = this.toView(saved);
    const notifMap: Partial<Record<OrderLifecycleStatus, OrderNotificationEventType>> = {
      [OrderLifecycleStatus.PREPARING]: "ORDER_PREPARING",
      [OrderLifecycleStatus.READY]: "ORDER_READY",
      [OrderLifecycleStatus.COMPLETED]: "ORDER_COMPLETED",
      [OrderLifecycleStatus.REJECTED]: "ORDER_REJECTED",
      [OrderLifecycleStatus.CANCELLED]: "ORDER_CANCELLED",
    };
    this.publishOrderSideEffects("order:updated", view, notifMap[dto.status], dto.reason);
    return view;
  }

  async extendPrepTime(
    idOrNumber: string,
    addMinutes: number,
    actor: AuthenticatedUser,
    options?: { excludeArchived?: boolean },
  ): Promise<OrderView> {
    const doc = await this.resolveOrder(idOrNumber, undefined, options);
    if (
      doc.status !== OrderLifecycleStatus.PENDING_ACCEPTANCE &&
      doc.status !== OrderLifecycleStatus.CONFIRMED &&
      doc.status !== OrderLifecycleStatus.PREPARING
    ) {
      throw new ConflictException(
        `Prep time can only be extended when order is awaiting acceptance, confirmed, or preparing.`,
      );
    }

    const maxExtension = await this.resolveMaxPrepExtensionMinutes();
    const currentExt = doc.prepExtensionMinutes ?? 0;
    const nextExt = Math.min(maxExtension, currentExt + addMinutes);
    if (nextExt === currentExt) {
      throw new BadRequestException(
        `Maximum preparation extension of ${maxExtension} minutes already reached.`,
      );
    }

    const now = new Date();
    const appliedMinutes = nextExt - currentExt;
    const updateSet: Record<string, unknown> = {
      prepExtensionMinutes: nextExt,
      statusHistory: [
        ...(doc.statusHistory ?? []),
        {
          status: doc.status,
          changedAt: now,
          actorId: actor.id,
          actorRole: actor.role,
          note: `Preparation time extended to +${nextExt} minutes.`,
        },
      ],
    };
    if (doc.status === OrderLifecycleStatus.PREPARING) {
      const startAt = doc.preparingAt ? new Date(doc.preparingAt) : now;
      updateSet.preparingAt = startAt;
      const baseReadyMs = doc.estimatedReadyAt
        ? new Date(doc.estimatedReadyAt).getTime()
        : this.computePrepReadyAt(startAt, doc.prepMinutes ?? 15, currentExt).getTime();
      updateSet.estimatedReadyAt = new Date(
        Math.max(baseReadyMs + appliedMinutes * 60_000, now.getTime() + appliedMinutes * 60_000),
      );
    }

    const model = this.requireOrderModel();
    const saved = await model
      .findOneAndUpdate(
        { _id: doc._id, status: doc.status, prepExtensionMinutes: currentExt },
        { $set: updateSet },
        { new: true },
      )
      .exec();
    if (!saved) {
      throw new ConflictException(
        `Order #${doc.orderNumber} preparation time was updated concurrently; please refresh.`,
      );
    }
    const view = this.toView(saved);
    this.publishOrderSideEffects("order:updated", view);
    return view;
  }

  async updateManualDelivery(
    idOrNumber: string,
    dto: UpdateManualDeliveryDto,
    actor: AuthenticatedUser,
  ): Promise<OrderView> {
    const doc = await this.resolveOrder(idOrNumber);
    if (
      doc.status !== OrderLifecycleStatus.CONFIRMED &&
      doc.status !== OrderLifecycleStatus.PREPARING &&
      doc.status !== OrderLifecycleStatus.READY
    ) {
      throw new ConflictException(
        `Manual delivery booking requires an accepted order (current status: ${doc.status}).`,
      );
    }

    doc.manualDispatch = {
      booked: dto.booked,
      ...(dto.partnerLabel?.trim() ? { partnerLabel: dto.partnerLabel.trim() } : {}),
      ...(dto.trackingReference?.trim() ? { trackingReference: dto.trackingReference.trim() } : {}),
      ...(dto.notes?.trim() ? { notes: dto.notes.trim() } : {}),
      updatedAt: new Date(),
      updatedBy: actor.id,
    };

    const saved = await doc.save();
    const view = this.toView(saved);
    this.publishOrderSideEffects("order:updated", view);
    return view;
  }
}
