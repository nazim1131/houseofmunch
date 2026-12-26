import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type ContactInquiryDocument = HydratedDocument<ContactInquiry>;

export type ContactInquiryStatus = "NEW" | "REVIEWED" | "RESOLVED";

export type ContactNotificationStatus = "PENDING" | "SENT" | "SKIPPED_UNCONFIGURED" | "FAILED";

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "contact_inquiries",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class ContactInquiry {
  @Prop({ type: String, required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 20 })
  phone!: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 32 })
  orderId?: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 500 })
  message!: string;

  @Prop({
    type: String,
    required: true,
    enum: ["NEW", "REVIEWED", "RESOLVED"],
    default: "NEW",
  })
  status!: ContactInquiryStatus;

  @Prop({
    type: String,
    required: true,
    enum: ["PENDING", "SENT", "SKIPPED_UNCONFIGURED", "FAILED"],
    default: "PENDING",
  })
  notificationStatus!: ContactNotificationStatus;

  @Prop({ type: Number, default: 0, min: 0 })
  notificationAttempts!: number;

  @Prop({ type: String, required: false, trim: true, lowercase: true, maxlength: 160 })
  notificationRecipient?: string;

  @Prop({ type: Date, required: false })
  notificationSentAt?: Date;

  @Prop({ type: String, required: false, trim: true, maxlength: 240 })
  notificationError?: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 128 })
  idempotencyKey?: string;

  @Prop({ type: Date, required: true, default: () => new Date() })
  submittedAt!: Date;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ContactInquirySchema = SchemaFactory.createForClass(ContactInquiry);

ContactInquirySchema.index({ status: 1, submittedAt: -1 });
ContactInquirySchema.index({ notificationStatus: 1, submittedAt: -1 });
ContactInquirySchema.index({ phone: 1, submittedAt: -1 });
ContactInquirySchema.index({ submittedAt: -1 });
ContactInquirySchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
