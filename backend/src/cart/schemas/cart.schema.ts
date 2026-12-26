import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";
import { User } from "../../users/schemas/user.schema";

export type CartDocument = HydratedDocument<Cart>;

@Schema({ _id: false })
export class CartItemRecord {
  @Prop({ type: String, required: true })
  lineId!: string;

  @Prop({ type: Types.ObjectId, required: true })
  productId!: Types.ObjectId;

  @Prop({ type: [Types.ObjectId], default: [] })
  addOnOptionIds!: Types.ObjectId[];

  @Prop({ type: Number, required: true, min: 1, max: 50 })
  quantity!: number;
}

export const CartItemRecordSchema = SchemaFactory.createForClass(CartItemRecord);

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "carts",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class Cart {
  @Prop({ type: Types.ObjectId, ref: User.name, required: true })
  customerId!: Types.ObjectId;

  @Prop({ type: [CartItemRecordSchema], default: [] })
  items!: CartItemRecord[];

  @Prop({ type: Number, default: 0, min: 0 })
  revision!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const CartSchema = SchemaFactory.createForClass(Cart);

CartSchema.index({ customerId: 1 }, { unique: true });
