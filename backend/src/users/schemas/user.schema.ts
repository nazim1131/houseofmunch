import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";
import { AccountStatus, Role } from "../../common/enums/role.enum";

export type UserDocument = HydratedDocument<User>;

function sanitizeUserOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.passwordHash;
  delete ret.__v;
  return ret;
}

export interface SavedAddressRecord {
  id: string;
  label: string;
  address: string;
  landmark: string;
  contact: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  mapPinLabel?: string;
  deliveryInstructions?: string;
  isDefault: boolean;
  updatedAt: Date;
}

export interface CustomerNotificationPreferencesRecord {
  smsOptIn: boolean;
  whatsappOptIn: boolean;
  updatedAt?: Date;
}

@Schema({ _id: false })
export class SavedAddressSchemaClass {
  @Prop({ type: String, required: true, trim: true, maxlength: 64 })
  id!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 40 })
  label!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 250 })
  address!: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 200, default: "" })
  landmark!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 30 })
  contact!: string;

  @Prop({ type: Number, required: false })
  latitude?: number;

  @Prop({ type: Number, required: false })
  longitude?: number;

  @Prop({ type: String, required: false, trim: true, maxlength: 350 })
  formattedAddress?: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 120 })
  mapPinLabel?: string;

  @Prop({ type: String, required: false, trim: true, maxlength: 250 })
  deliveryInstructions?: string;

  @Prop({ type: Boolean, default: false })
  isDefault!: boolean;

  @Prop({ type: Date, default: () => new Date() })
  updatedAt!: Date;
}

const SavedAddressMongooseSchema = SchemaFactory.createForClass(SavedAddressSchemaClass);

@Schema({
  timestamps: true,
  collection: "users",
  toJSON: { transform: sanitizeUserOutput },
  toObject: { transform: sanitizeUserOutput },
})
export class User {
  @Prop({ required: true, trim: true, minlength: 1, maxlength: 120 })
  name!: string;

  @Prop({ required: false, trim: true, lowercase: true })
  email?: string;

  @Prop({ required: false, trim: true })
  phone?: string;

  @Prop({ required: false, select: false })
  passwordHash?: string;

  @Prop({ required: true, enum: Role, type: String, immutable: true })
  role!: Role;

  @Prop({ type: [String], default: [] })
  permissions!: string[];

  @Prop({ required: true, enum: AccountStatus, type: String, default: AccountStatus.ACTIVE })
  status!: AccountStatus;

  @Prop({ type: Boolean, default: false })
  phoneVerified!: boolean;

  @Prop({ type: Boolean, default: false })
  emailVerified!: boolean;

  @Prop({ type: [SavedAddressMongooseSchema], default: [] })
  savedAddresses!: SavedAddressRecord[];

  @Prop({
    type: {
      smsOptIn: { type: Boolean, default: false },
      whatsappOptIn: { type: Boolean, default: false },
      updatedAt: { type: Date, required: false },
    },
    _id: false,
    default: () => ({ smsOptIn: false, whatsappOptIn: false }),
  })
  notificationPreferences!: CustomerNotificationPreferencesRecord;

  @Prop({ type: Date, required: false })
  lastLoginAt?: Date;

  createdAt?: Date;
  updatedAt?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: { email: { $type: "string" } },
  },
);

UserSchema.index(
  { phone: 1 },
  {
    unique: true,
    partialFilterExpression: { phone: { $type: "string" } },
  },
);
