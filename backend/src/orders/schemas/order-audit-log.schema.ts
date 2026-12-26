import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type OrderAuditAction = "ARCHIVE" | "RESTORE";

export type OrderAuditLogDocument = HydratedDocument<OrderAuditLog>;

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "order_audit_logs",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class OrderAuditLog {
  @Prop({
    type: String,
    required: true,
    enum: ["ARCHIVE", "RESTORE"],
  })
  action!: OrderAuditAction;

  @Prop({ type: String, required: true, index: true })
  orderId!: string;

  @Prop({ type: String, required: true, index: true })
  orderNumber!: string;

  @Prop({ type: String, required: true })
  actorId!: string;

  @Prop({ type: String, required: true })
  actorName!: string;

  @Prop({ type: String, required: true })
  actorRole!: string;

  @Prop({ type: String, required: true, maxlength: 500 })
  summary!: string;

  @Prop({ type: Object, required: false })
  details?: Record<string, unknown>;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OrderAuditLogSchema = SchemaFactory.createForClass(OrderAuditLog);
OrderAuditLogSchema.index({ createdAt: -1 });
OrderAuditLogSchema.index({ orderId: 1, createdAt: -1 });
OrderAuditLogSchema.index({ orderNumber: 1, createdAt: -1 });
