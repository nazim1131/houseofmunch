import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type OtpPurpose = "EMAIL_VERIFY" | "PASSWORD_RESET";
export type OtpChallengeDocument = HydratedDocument<OtpChallenge>;

@Schema({ timestamps: true, collection: "otp_challenges" })
export class OtpChallenge {
  @Prop({ required: true, trim: true, lowercase: true, index: true })
  email!: string;

  @Prop({ required: true, enum: ["EMAIL_VERIFY", "PASSWORD_RESET"], type: String })
  purpose!: OtpPurpose;

  @Prop({ required: true })
  codeHash!: string;

  @Prop({ required: true })
  salt!: string;

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop({ required: true })
  resendAvailableAt!: Date;

  @Prop({ type: Number, default: 0 })
  attempts!: number;

  @Prop({ type: Number, required: true })
  maxAttempts!: number;

  @Prop({ type: Boolean, default: false })
  invalidated!: boolean;

  @Prop({ type: Date, default: null })
  consumedAt!: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OtpChallengeSchema = SchemaFactory.createForClass(OtpChallenge);

OtpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
OtpChallengeSchema.index({ email: 1, purpose: 1, createdAt: -1 });
