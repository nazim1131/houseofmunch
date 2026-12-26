import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";
import { User } from "./user.schema";

export type AccountDeletionRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";

export type AccountDeletionRequestDocument = HydratedDocument<AccountDeletionRequest>;

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "account_deletion_requests",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class AccountDeletionRequest {
  @Prop({ type: Types.ObjectId, ref: User.name, required: true })
  customerId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, maxlength: 120 })
  customerName!: string;

  @Prop({ type: String, required: true, trim: true, lowercase: true, maxlength: 160 })
  customerEmail!: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 30, default: "" })
  customerPhone!: string;

  @Prop({
    type: String,
    required: true,
    enum: ["PENDING", "APPROVED", "REJECTED", "COMPLETED"],
    default: "PENDING",
    index: true,
  })
  status!: AccountDeletionRequestStatus;

  @Prop({ type: String, required: false, trim: true, maxlength: 500 })
  reason?: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 500 })
  rejectionReason?: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 500 })
  failureReason?: string;

  @Prop({ type: Date, required: true, default: () => new Date() })
  requestedAt!: Date;

  @Prop({ type: Date, required: false })
  reviewedAt?: Date;

  @Prop({ type: String, required: false })
  reviewedBy?: string;

  @Prop({ type: String, required: false })
  reviewedByName?: string;

  @Prop({ type: Date, required: false })
  completedAt?: Date;

  createdAt?: Date;
  updatedAt?: Date;
}

export const AccountDeletionRequestSchema = SchemaFactory.createForClass(AccountDeletionRequest);
AccountDeletionRequestSchema.index({ status: 1, requestedAt: -1 });
AccountDeletionRequestSchema.index(
  { customerId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "PENDING" },
  },
);

export type CustomerAuditAction =
  | "DELETION_REQUESTED"
  | "DELETION_APPROVED"
  | "DELETION_REJECTED"
  | "DELETION_COMPLETED"
  | "DELETION_FAILED"
  | "DIRECT_DELETED";

export type CustomerAuditLogDocument = HydratedDocument<CustomerAuditLog>;

@Schema({
  timestamps: true,
  collection: "customer_audit_logs",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class CustomerAuditLog {
  @Prop({
    type: String,
    required: true,
    enum: [
      "DELETION_REQUESTED",
      "DELETION_APPROVED",
      "DELETION_REJECTED",
      "DELETION_COMPLETED",
      "DELETION_FAILED",
      "DIRECT_DELETED",
    ],
  })
  action!: CustomerAuditAction;

  @Prop({ type: String, required: true, index: true })
  customerId!: string;

  @Prop({ type: String, required: false, index: true })
  requestId?: string;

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

export const CustomerAuditLogSchema = SchemaFactory.createForClass(CustomerAuditLog);
CustomerAuditLogSchema.index({ createdAt: -1 });
CustomerAuditLogSchema.index({ customerId: 1, createdAt: -1 });
