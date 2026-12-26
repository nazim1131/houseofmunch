import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";
import { User } from "../../users/schemas/user.schema";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../enums/order.enum";

export type OrderDocument = HydratedDocument<Order>;

@Schema({ _id: false })
export class OrderSelectedAddOnSnapshot {
  @Prop({ type: String, required: true })
  optionId!: string;

  @Prop({ type: String, required: true })
  groupId!: string;

  @Prop({ type: String, required: true })
  groupName!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: false })
  shortName?: string;

  @Prop({ type: Number, required: true, min: 0 })
  pricePaise!: number;

  @Prop({ type: Number, required: true, min: 0 })
  price!: number;
}

@Schema({ _id: false })
export class OrderLineItemSnapshot {
  @Prop({ type: String, required: true })
  productId!: string;

  @Prop({ type: String, required: true })
  productSlug!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: Boolean, default: true })
  veg!: boolean;

  @Prop({ type: Number, required: true, min: 1 })
  quantity!: number;

  @Prop({ type: Number, required: true, min: 1 })
  unitBasePricePaise!: number;

  @Prop({ type: Number, required: true, min: 0 })
  unitAddOnsPricePaise!: number;

  @Prop({ type: Number, required: true, min: 1 })
  unitPricePaise!: number;

  @Prop({ type: Number, required: true, min: 1 })
  lineTotalPaise!: number;

  @Prop({ type: Number, required: true, min: 0.01 })
  unitPrice!: number;

  @Prop({ type: Number, required: true, min: 0.01 })
  lineTotal!: number;

  @Prop({ type: String, default: "" })
  note!: string;

  @Prop({ type: [SchemaFactory.createForClass(OrderSelectedAddOnSnapshot)], default: [] })
  addOns!: OrderSelectedAddOnSnapshot[];
}

@Schema({ _id: false })
export class OrderTaxLineSnapshot {
  @Prop({ type: String, required: true })
  id!: string;

  @Prop({ type: String, required: true })
  label!: string;

  @Prop({ type: String, required: true })
  shortLabel!: string;

  @Prop({ type: Number, required: true })
  ratePercent!: number;

  @Prop({ type: Number, required: true, min: 0 })
  amountPaise!: number;

  @Prop({ type: Number, required: true, min: 0 })
  amount!: number;
}

@Schema({ _id: false })
export class OrderCustomerSnapshot {
  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  email!: string;

  @Prop({ type: String, required: true })
  phone!: string;
}

@Schema({ _id: false })
export class OrderDeliverySnapshot {
  @Prop({ type: String, required: true })
  address!: string;

  @Prop({ type: String, default: "" })
  landmark!: string;

  @Prop({ type: String, required: true })
  contact!: string;

  @Prop({ type: Number, required: false })
  latitude?: number;

  @Prop({ type: Number, required: false })
  longitude?: number;

  @Prop({ type: String, required: false })
  formattedAddress?: string;

  @Prop({ type: String, required: false })
  mapPinLabel?: string;

  @Prop({ type: String, required: false })
  deliveryInstructions?: string;
}

@Schema({ _id: false })
export class OrderManualDispatch {
  @Prop({ type: Boolean, default: false })
  booked!: boolean;

  @Prop({ type: String, required: false })
  partnerLabel?: string;

  @Prop({ type: String, required: false })
  trackingReference?: string;

  @Prop({ type: String, required: false })
  notes?: string;

  @Prop({ type: Date, required: false })
  updatedAt?: Date;

  @Prop({ type: String, required: false })
  updatedBy?: string;
}

@Schema({ _id: false })
export class OrderStatusHistoryEntry {
  @Prop({ type: String, required: true })
  status!: string;

  @Prop({ type: Date, required: true })
  changedAt!: Date;

  @Prop({ type: String, required: true })
  actorId!: string;

  @Prop({ type: String, required: true })
  actorRole!: string;

  @Prop({ type: String, required: false })
  note?: string;
}

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "orders",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class Order {
  @Prop({ type: String, required: true })
  orderNumber!: string;

  @Prop({ type: Types.ObjectId, ref: User.name, required: true, index: true })
  customerId!: Types.ObjectId;

  @Prop({ type: String, required: false })
  idempotencyKey?: string;

  @Prop({ type: SchemaFactory.createForClass(OrderCustomerSnapshot), required: true })
  customer!: OrderCustomerSnapshot;

  @Prop({ type: SchemaFactory.createForClass(OrderDeliverySnapshot), required: true })
  delivery!: OrderDeliverySnapshot;

  @Prop({
    type: SchemaFactory.createForClass(OrderManualDispatch),
    default: () => ({ booked: false }),
  })
  manualDispatch!: OrderManualDispatch;

  @Prop({ type: [SchemaFactory.createForClass(OrderLineItemSnapshot)], required: true })
  items!: OrderLineItemSnapshot[];

  @Prop({ type: String, default: "INR" })
  currency!: "INR";

  @Prop({ type: Number, required: true, min: 0 })
  itemsSubtotalPaise!: number;

  @Prop({ type: Number, required: true, min: 0 })
  addOnsSubtotalPaise!: number;

  @Prop({ type: Number, required: true, min: 0 })
  subtotalPaise!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  deliveryFeePaise!: number;

  @Prop({ type: Number, required: true, min: 0 })
  taxTotalPaise!: number;

  @Prop({ type: Number, required: true, min: 0 })
  totalPaise!: number;

  @Prop({ type: [SchemaFactory.createForClass(OrderTaxLineSnapshot)], default: [] })
  taxLines!: OrderTaxLineSnapshot[];

  @Prop({ type: Number, required: true, min: 0 })
  itemsSubtotal!: number;

  @Prop({ type: Number, required: true, min: 0 })
  addOnsSubtotal!: number;

  @Prop({ type: Number, required: true, min: 0 })
  subtotal!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  deliveryFee!: number;

  @Prop({ type: Number, required: true, min: 0 })
  taxTotal!: number;

  @Prop({ type: Number, required: true, min: 0 })
  total!: number;

  @Prop({ type: String, default: "", maxlength: 500 })
  orderNotes!: string;

  @Prop({ type: Number, default: 15, min: 1, max: 180 })
  prepMinutes!: number;

  @Prop({ type: Number, default: 0, min: 0, max: 10 })
  prepExtensionMinutes!: number;

  @Prop({
    type: String,
    enum: OrderLifecycleStatus,
    default: OrderLifecycleStatus.PENDING_PAYMENT,
    index: true,
  })
  status!: OrderLifecycleStatus;

  @Prop({
    type: String,
    enum: OrderPaymentStatus,
    default: OrderPaymentStatus.PENDING,
  })
  paymentStatus!: OrderPaymentStatus;

  @Prop({ type: String, required: false })
  razorpayOrderId?: string;

  @Prop({ type: String, required: false })
  razorpayPaymentId?: string;

  @Prop({ type: String, required: false })
  paymentMethod?: string;

  @Prop({ type: Date, required: false })
  paymentAuthorizedAt?: Date;

  @Prop({ type: Date, required: false })
  paymentCapturedAt?: Date;

  @Prop({ type: String, required: false })
  paymentFailureReason?: string;

  @Prop({ type: String, required: false })
  razorpayRefundId?: string;

  @Prop({ type: Number, required: false, min: 0 })
  refundAmountPaise?: number;

  @Prop({ type: String, required: false })
  refundStatus?: string;

  @Prop({ type: Date, required: false })
  refundedAt?: Date;

  @Prop({ type: String, required: false })
  cancellationReason?: string;

  @Prop({ type: String, required: false })
  cancelledBy?: string;

  @Prop({ type: Date, required: false })
  cancelledAt?: Date;

  @Prop({ type: String, required: false })
  rejectionReason?: string;

  @Prop({ type: Date, required: false })
  rejectedAt?: Date;

  @Prop({ type: Date, required: false })
  confirmedAt?: Date;

  @Prop({ type: Date, required: false })
  preparingAt?: Date;

  @Prop({ type: Date, required: false })
  estimatedReadyAt?: Date;

  @Prop({ type: Date, required: false })
  readyAt?: Date;

  @Prop({ type: Date, required: false })
  completedAt?: Date;

  @Prop({ type: [SchemaFactory.createForClass(OrderStatusHistoryEntry)], default: [] })
  statusHistory!: OrderStatusHistoryEntry[];

  @Prop({ type: Boolean, default: false, index: true })
  isArchived!: boolean;

  @Prop({ type: Date, required: false })
  archivedAt?: Date;

  @Prop({ type: String, required: false })
  archivedBy?: string;

  @Prop({ type: String, required: false })
  archivedByName?: string;

  @Prop({ type: Number, default: 0, min: 0 })
  ownerAlertReminderCount!: number;

  @Prop({ type: Date, required: false })
  lastOwnerAlertReminderAt?: Date;

  @Prop({ type: String, enum: ["IDLE", "CLAIMED"], default: "IDLE" })
  ownerAlertClaimStatus?: "IDLE" | "CLAIMED";

  @Prop({ type: String, required: false })
  ownerAlertClaimToken?: string | null;

  @Prop({ type: Date, required: false })
  ownerAlertClaimedAt?: Date | null;

  @Prop({ type: Date, required: false })
  ownerAlertClaimExpiresAt?: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OrderSchema = SchemaFactory.createForClass(Order);

OrderSchema.index({ orderNumber: 1 }, { unique: true });
OrderSchema.index({ customerId: 1, createdAt: -1 });
OrderSchema.index({ customerId: 1, status: 1, createdAt: -1 });
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ isArchived: 1, createdAt: -1 });
OrderSchema.index({ isArchived: 1, status: 1, createdAt: -1 });
OrderSchema.index({ paymentStatus: 1, status: 1, createdAt: -1 });
OrderSchema.index({
  status: 1,
  paymentStatus: 1,
  isArchived: 1,
  ownerAlertReminderCount: 1,
  ownerAlertClaimExpiresAt: 1,
});
OrderSchema.index({ razorpayOrderId: 1 }, { sparse: true });
OrderSchema.index({ razorpayPaymentId: 1 }, { sparse: true });
OrderSchema.index(
  { customerId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  },
);
