import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type PaymentWebhookEventDocument = HydratedDocument<PaymentWebhookEvent>;

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "payment_webhook_events",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class PaymentWebhookEvent {
  @Prop({ type: String, required: true })
  eventId!: string;

  @Prop({ type: String, required: true })
  event!: string;

  @Prop({ type: String, required: false })
  razorpayOrderId?: string;

  @Prop({ type: String, required: false })
  razorpayPaymentId?: string;

  @Prop({ type: String, required: false })
  razorpayRefundId?: string;

  @Prop({ type: String, required: true, enum: ["PROCESSED", "IGNORED", "REJECTED"] })
  status!: "PROCESSED" | "IGNORED" | "REJECTED";

  @Prop({ type: String, required: false })
  note?: string;

  @Prop({ type: Date, required: true })
  processedAt!: Date;

  createdAt?: Date;
  updatedAt?: Date;
}

export const PaymentWebhookEventSchema = SchemaFactory.createForClass(PaymentWebhookEvent);

PaymentWebhookEventSchema.index({ eventId: 1 }, { unique: true });
PaymentWebhookEventSchema.index({ razorpayOrderId: 1, createdAt: -1 });
