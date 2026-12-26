import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type StoreSettingsDocument = HydratedDocument<StoreSettings>;

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "store_settings",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class StoreSettings {
  @Prop({ type: String, required: true, default: "default" })
  key!: string;

  @Prop({ type: Boolean, default: true })
  storeOpen!: boolean;

  @Prop({ type: String, enum: ["AUTO", "FORCE_OPEN", "FORCE_CLOSED"], default: "AUTO" })
  overrideMode!: "AUTO" | "FORCE_OPEN" | "FORCE_CLOSED";

  @Prop({ type: Date, required: false, default: null })
  overrideExpiresAt?: Date | null;

  @Prop({ type: String, required: true, trim: true, maxlength: 120, default: "House Of Munch" })
  businessName!: string;

  @Prop({ type: String, trim: true, maxlength: 30, default: "" })
  supportPhone!: string;

  @Prop({ type: String, trim: true, lowercase: true, maxlength: 160, default: "" })
  supportEmail!: string;

  @Prop({ type: String, trim: true, maxlength: 160, default: "" })
  addressLine1!: string;

  @Prop({ type: String, trim: true, maxlength: 160, default: "" })
  addressLine2!: string;

  @Prop({ type: String, trim: true, maxlength: 80, default: "" })
  city!: string;

  @Prop({ type: String, trim: true, maxlength: 80, default: "" })
  state!: string;

  @Prop({ type: String, trim: true, maxlength: 12, default: "" })
  pinCode!: string;

  @Prop({ type: String, trim: true, maxlength: 80, default: "India" })
  country!: string;

  @Prop({ type: String, trim: true, maxlength: 20, default: "" })
  openingTime!: string;

  @Prop({ type: String, trim: true, maxlength: 20, default: "" })
  closingTime!: string;

  @Prop({ type: Number, min: 1, max: 10, default: 10 })
  maxPrepExtensionMinutes!: number;

  @Prop({ type: Number, required: false, min: 0, max: 100, default: null })
  taxRatePercent?: number | null;

  @Prop({ type: String, trim: true, maxlength: 60, default: "Applicable Taxes" })
  taxLabel!: string;

  @Prop({ type: String, trim: true, maxlength: 30, default: "Taxes" })
  taxShortLabel!: string;

  @Prop({ type: Boolean, default: true })
  autoAcceptPaidOrders!: boolean;

  @Prop({ type: String, default: "EXTERNAL_PARTNER" })
  deliveryMode!: "EXTERNAL_PARTNER";

  @Prop({ type: String, trim: true, maxlength: 300, default: "" })
  deliveryNotes!: string;

  @Prop({ type: String, required: false })
  updatedBy?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const StoreSettingsSchema = SchemaFactory.createForClass(StoreSettings);

StoreSettingsSchema.index({ key: 1 }, { unique: true });
