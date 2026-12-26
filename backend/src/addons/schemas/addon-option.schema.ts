import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";
import { Product } from "../../products/schemas/product.schema";
import { AddOnGroup } from "./addon-group.schema";

export type AddOnOptionDocument = HydratedDocument<AddOnOption>;

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "addon_options",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class AddOnOption {
  @Prop({ type: Types.ObjectId, ref: AddOnGroup.name, required: true, index: true })
  groupId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: Product.name, required: true, index: true })
  productId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 80 })
  name!: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 40 })
  shortName?: string;

  @Prop({ type: Number, required: false, default: null, min: 0, max: 10000 })
  price!: number | null;

  @Prop({ type: Boolean, default: true })
  priceApproved!: boolean;

  @Prop({ type: Boolean, default: true })
  available!: boolean;

  @Prop({ type: Number, default: 1, min: 1, max: 10000 })
  displayOrder!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const AddOnOptionSchema = SchemaFactory.createForClass(AddOnOption);

AddOnOptionSchema.index({ groupId: 1, displayOrder: 1 });
AddOnOptionSchema.index({ productId: 1, available: 1 });
