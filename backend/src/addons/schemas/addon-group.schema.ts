import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";
import { Product } from "../../products/schemas/product.schema";

export type AddOnGroupDocument = HydratedDocument<AddOnGroup>;

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "addon_groups",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class AddOnGroup {
  @Prop({ type: Types.ObjectId, ref: Product.name, required: true, index: true })
  productId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 80 })
  name!: string;

  @Prop({ type: Boolean, default: false })
  required!: boolean;

  @Prop({ type: Number, default: 0, min: 0, max: 50 })
  minSelections!: number;

  @Prop({ type: Number, default: 1, min: 1, max: 50 })
  maxSelections!: number;

  @Prop({ type: Boolean, default: true })
  active!: boolean;

  @Prop({ type: Number, default: 1, min: 1, max: 10000 })
  displayOrder!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const AddOnGroupSchema = SchemaFactory.createForClass(AddOnGroup);

AddOnGroupSchema.index({ productId: 1, displayOrder: 1 });
AddOnGroupSchema.index({ productId: 1, active: 1 });
