import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";
import { Role } from "../../common/enums/role.enum";

export type InAppNotificationDocument = HydratedDocument<InAppNotification>;

export type InAppNotificationCategory = "Orders" | "Kitchen" | "System" | "Payments";

@Schema({
  timestamps: true,
  collection: "in_app_notifications",
})
export class InAppNotification {
  @Prop({ type: String, required: true })
  dedupeKey!: string;

  @Prop({ type: String, required: true, enum: [Role.ADMIN, Role.MANAGER, Role.CUSTOMER] })
  targetRole!: Role;

  @Prop({ type: String, required: false, default: null })
  targetUserId?: string | null;

  @Prop({
    type: String,
    required: true,
    enum: ["Orders", "Kitchen", "System", "Payments"],
    default: "Orders",
  })
  category!: InAppNotificationCategory;

  @Prop({ type: String, required: true })
  eventType!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  title!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 500 })
  description!: string;

  @Prop({ type: String, required: false })
  orderId?: string;

  @Prop({ type: String, required: false })
  orderNumber?: string;

  @Prop({ type: Boolean, default: false })
  actionable!: boolean;

  @Prop({ type: [String], default: [] })
  readByUserIds!: string[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const InAppNotificationSchema = SchemaFactory.createForClass(InAppNotification);

InAppNotificationSchema.index({ dedupeKey: 1 }, { unique: true });
InAppNotificationSchema.index({ targetRole: 1, targetUserId: 1, createdAt: -1 });
