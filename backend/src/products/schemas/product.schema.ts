import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";
import { Category } from "../../categories/schemas/category.schema";

export type ProductDocument = HydratedDocument<Product>;

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({ _id: false })
export class ProductMediaAsset {
  @Prop({ type: String, required: true, trim: true })
  publicId!: string;

  @Prop({ type: String, required: true, trim: true })
  url!: string;

  @Prop({ type: String, required: true, trim: true })
  secureUrl!: string;

  @Prop({ type: String, required: false, trim: true })
  thumbnailUrl?: string;

  @Prop({ type: Number, required: false })
  width?: number;

  @Prop({ type: Number, required: false })
  height?: number;

  @Prop({ type: Number, required: false })
  bytes?: number;

  @Prop({ type: String, required: false })
  format?: string;

  @Prop({ type: Boolean, default: false })
  isPrimary!: boolean;
}

@Schema({
  timestamps: true,
  collection: "products",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class Product {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ required: true, trim: true, lowercase: true, maxlength: 140 })
  slug!: string;

  @Prop({ required: true, trim: true, maxlength: 2000 })
  description!: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 300 })
  shortDescription?: string;

  @Prop({ required: true, trim: true, maxlength: 4000 })
  longDescription!: string;

  @Prop({ type: Types.ObjectId, ref: Category.name, required: true, index: true })
  categoryId!: Types.ObjectId;

  @Prop({ type: Number, required: false, default: null, min: 0.01, max: 100000 })
  price!: number | null;

  @Prop({ type: Boolean, default: true })
  priceApproved!: boolean;

  @Prop({ type: Number, required: false, default: null, min: 0.01, max: 100000 })
  discountedPrice?: number | null;

  @Prop({ type: Boolean, default: true })
  veg!: boolean;

  @Prop({ type: String, trim: true, default: "", maxlength: 500 })
  image!: string;

  @Prop({ type: [String], default: [] })
  gallery!: string[];

  @Prop({ type: [SchemaFactory.createForClass(ProductMediaAsset)], default: [] })
  mediaAssets!: ProductMediaAsset[];

  @Prop({ type: String, trim: true, default: "Regular size", maxlength: 120 })
  defaultNote!: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 60 })
  badge?: string;

  @Prop({ type: Number, default: 15, min: 1, max: 180 })
  prepMinutes!: number;

  @Prop({ type: Boolean, default: true })
  available!: boolean;

  @Prop({ type: Boolean, default: false })
  featured!: boolean;

  @Prop({ type: Number, default: 1, min: 1, max: 10000 })
  displayOrder!: number;

  @Prop({ type: [String], default: [] })
  pairsWith!: string[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const ProductSchema = SchemaFactory.createForClass(Product);

ProductSchema.index({ slug: 1 }, { unique: true });
ProductSchema.index({ categoryId: 1, available: 1, displayOrder: 1 });
ProductSchema.index({ featured: 1, available: 1 });
ProductSchema.index({ name: "text", description: "text" });
