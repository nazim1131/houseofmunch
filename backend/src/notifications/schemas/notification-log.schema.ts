import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type NotificationLogDocument = HydratedDocument<NotificationLog>;

export type NotificationChannel = "EMAIL" | "SMS" | "WHATSAPP" | "PUSH";

export type OrderNotificationEventType =
  | "ORDER_CREATED"
  | "PAYMENT_CONFIRMED"
  | "NEW_ORDER_REMINDER"
  | "ORDER_PREPARING"
  | "ORDER_READY"
  | "ORDER_COMPLETED"
  | "ORDER_REJECTED"
  | "ORDER_CANCELLED"
  | "REFUND_INITIATED"
  | "REFUND_PROCESSED"
  | "REFUND_FAILED";

@Schema({
  timestamps: true,
  collection: "notification_logs",
})
export class NotificationLog {
  @Prop({ type: String, required: true })
  idempotencyKey!: string;

  @Prop({ type: String, required: true, enum: ["EMAIL", "SMS", "WHATSAPP", "PUSH"] })
  channel!: NotificationChannel;

  @Prop({ type: String, required: true })
  eventType!: OrderNotificationEventType;

  @Prop({ type: String, required: true })
  orderId!: string;

  @Prop({ type: String, required: true })
  orderNumber!: string;

  @Prop({ type: String, required: true })
  templateId!: string;

  @Prop({
    type: String,
    required: true,
    enum: ["PENDING", "SENT", "SKIPPED_UNCONFIGURED", "SKIPPED_OPT_OUT", "FAILED"],
  })
  status!: "PENDING" | "SENT" | "SKIPPED_UNCONFIGURED" | "SKIPPED_OPT_OUT" | "FAILED";

  @Prop({ type: Number, default: 0 })
  attempts!: number;

  @Prop({ type: String, required: false })
  lastError?: string;

  @Prop({ type: Date, required: false })
  sentAt?: Date;
}

export const NotificationLogSchema = SchemaFactory.createForClass(NotificationLog);

NotificationLogSchema.index({ idempotencyKey: 1 }, { unique: true });
NotificationLogSchema.index({ orderNumber: 1, createdAt: -1 });
