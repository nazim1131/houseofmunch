import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type CategoryDocument = HydratedDocument<Category>;

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "categories",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class Category {
  @Prop({ required: true, trim: true, maxlength: 80 })
  name!: string;

  @Prop({ required: true, trim: true, lowercase: true })
  nameNormalized!: string;

  @Prop({ type: String, required: true, trim: true, lowercase: true, maxlength: 100 })
  slug!: string;

  @Prop({ type: [String], default: [] })
  legacySlugs!: string[];

  @Prop({ required: true, trim: true, maxlength: 120 })
  displayName!: string;

  @Prop({ type: String, trim: true, default: "", maxlength: 500 })
  description!: string;

  @Prop({ type: String, trim: true, default: "", maxlength: 500 })
  image!: string;

  @Prop({ type: Boolean, default: true })
  active!: boolean;

  @Prop({ type: Number, default: 1, min: 1, max: 10000 })
  displayOrder!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const CategorySchema = SchemaFactory.createForClass(Category);

CategorySchema.index({ slug: 1 }, { unique: true });
CategorySchema.index({ nameNormalized: 1 }, { unique: true });
CategorySchema.index({ legacySlugs: 1 });
CategorySchema.index({ active: 1, displayOrder: 1 });
