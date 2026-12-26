import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";
import { Role } from "../../common/enums/role.enum";

export type DevicePushTokenDocument = HydratedDocument<DevicePushToken>;

@Schema({
  timestamps: true,
  collection: "device_push_tokens",
})
export class DevicePushToken {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, enum: [Role.ADMIN], default: Role.ADMIN })
  role!: Role;

  @Prop({ type: String, required: true })
  token!: string;

  @Prop({ type: String, required: true, enum: ["android"], default: "android" })
  platform!: "android";

  @Prop({ type: String, required: false, trim: true, maxlength: 140 })
  deviceId?: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 140 })
  deviceName?: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 40 })
  appVersion?: string;

  @Prop({ type: Boolean, default: true, index: true })
  active!: boolean;

  @Prop({ type: Date, default: () => new Date() })
  lastSeenAt!: Date;

  @Prop({ type: Date, required: false })
  invalidatedAt?: Date;

  @Prop({ type: String, required: false, maxlength: 200 })
  invalidationReason?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const DevicePushTokenSchema = SchemaFactory.createForClass(DevicePushToken);

DevicePushTokenSchema.index({ token: 1 }, { unique: true });
DevicePushTokenSchema.index({ userId: 1, active: 1 });
