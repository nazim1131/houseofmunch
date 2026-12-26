import { Injectable, Logger, Optional, ServiceUnavailableException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { Role } from "../common/enums/role.enum";
import { DevicePushToken, type DevicePushTokenDocument } from "./schemas/device-push-token.schema";

export interface RegisterPushTokenInput {
  userId: string;
  token: string;
  platform: "android";
  deviceId?: string;
  deviceName?: string;
  appVersion?: string;
}

export interface DevicePushTokenView {
  id: string;
  platform: "android";
  deviceId?: string;
  deviceName?: string;
  appVersion?: string;
  active: boolean;
  lastSeenAt: string;
}

function maskToken(token: string): string {
  if (token.length <= 8) return "***";
  return `...${token.slice(-6)}`;
}

@Injectable()
export class PushTokensService {
  private readonly logger = new Logger(PushTokensService.name);

  constructor(
    @Optional()
    @InjectModel(DevicePushToken.name)
    private readonly tokenModel: Model<DevicePushTokenDocument> | null,
  ) {}

  private requireModel(): Model<DevicePushTokenDocument> {
    if (!this.tokenModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.tokenModel;
  }

  async registerOwnerToken(input: RegisterPushTokenInput): Promise<DevicePushTokenView> {
    const model = this.requireModel();
    const now = new Date();
    const normalizedToken = input.token.trim();

    let doc = await model.findOne({ token: normalizedToken }).exec();
    if (doc) {
      doc.userId = input.userId;
      doc.role = Role.ADMIN;
      doc.platform = input.platform;
      if (input.deviceId?.trim()) doc.deviceId = input.deviceId.trim();
      if (input.deviceName?.trim()) doc.deviceName = input.deviceName.trim();
      if (input.appVersion?.trim()) doc.appVersion = input.appVersion.trim();
      doc.active = true;
      doc.lastSeenAt = now;
      doc.invalidatedAt = undefined;
      doc.invalidationReason = undefined;
      await doc.save();
    } else {
      doc = await model.create({
        userId: input.userId,
        role: Role.ADMIN,
        token: normalizedToken,
        platform: input.platform,
        ...(input.deviceId?.trim() ? { deviceId: input.deviceId.trim() } : {}),
        ...(input.deviceName?.trim() ? { deviceName: input.deviceName.trim() } : {}),
        ...(input.appVersion?.trim() ? { appVersion: input.appVersion.trim() } : {}),
        active: true,
        lastSeenAt: now,
      });
    }

    this.logger.log(`Registered Owner FCM token ${maskToken(normalizedToken)}.`);

    return {
      id: String(doc._id),
      platform: doc.platform,
      ...(doc.deviceId ? { deviceId: doc.deviceId } : {}),
      ...(doc.deviceName ? { deviceName: doc.deviceName } : {}),
      ...(doc.appVersion ? { appVersion: doc.appVersion } : {}),
      active: Boolean(doc.active),
      lastSeenAt: new Date(doc.lastSeenAt).toISOString(),
    };
  }

  async deactivateOwnerToken(userId: string, token: string): Promise<{ deactivated: boolean }> {
    if (!this.tokenModel) {
      return { deactivated: false };
    }
    const normalizedToken = token.trim();
    const res = await this.tokenModel
      .updateOne(
        { userId, token: normalizedToken, active: true },
        {
          $set: {
            active: false,
            invalidatedAt: new Date(),
            invalidationReason: "OWNER_LOGOUT",
          },
        },
      )
      .exec();

    const modified = (res as { modifiedCount?: number }).modifiedCount ?? 0;
    if (modified > 0) {
      this.logger.log(`Deactivated Owner FCM token ${maskToken(normalizedToken)} on logout.`);
    }
    return { deactivated: modified > 0 };
  }

  async deactivateInvalidTokens(tokens: string[], reason = "FCM_UNREGISTERED"): Promise<number> {
    if (!this.tokenModel || tokens.length === 0) {
      return 0;
    }
    const unique = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)));
    if (unique.length === 0) return 0;

    const res = await this.tokenModel
      .updateMany(
        { token: { $in: unique }, active: true },
        {
          $set: {
            active: false,
            invalidatedAt: new Date(),
            invalidationReason: reason.slice(0, 180),
          },
        },
      )
      .exec();

    const modified = (res as { modifiedCount?: number }).modifiedCount ?? 0;
    if (modified > 0) {
      this.logger.warn(`Deactivated ${modified} invalid/unregistered FCM token(s).`);
    }
    return modified;
  }

  async listActiveOwnerTokens(ownerUserId?: string): Promise<string[]> {
    if (!this.tokenModel) {
      return [];
    }
    const filter: Record<string, unknown> = {
      role: Role.ADMIN,
      active: true,
    };
    const pinnedOwnerId = (ownerUserId ?? process.env.MOBILE_OWNER_ADMIN_ID ?? "").trim();
    if (pinnedOwnerId.length > 0) {
      filter.userId = pinnedOwnerId;
    }
    const docs = await this.tokenModel.find(filter).exec();
    return docs.map((d) => d.token).filter(Boolean);
  }
}
