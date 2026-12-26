import {
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import * as crypto from "node:crypto";
import { Model, Types } from "mongoose";
import { AccountStatus, Role } from "../../common/enums/role.enum";
import { UserDocument } from "../../users/schemas/user.schema";
import { UsersService } from "../../users/users.service";
import { RefreshSession, RefreshSessionDocument } from "../schemas/refresh-session.schema";
import { AuthTokenService } from "./auth-token.service";

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

@Injectable()
export class SessionService {
  constructor(
    @Optional()
    @InjectModel(RefreshSession.name)
    private readonly sessionModel: Model<RefreshSessionDocument> | null,
    private readonly tokenService: AuthTokenService,
    private readonly usersService: UsersService,
  ) {}

  private requireModel(): Model<RefreshSessionDocument> {
    if (!this.sessionModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.sessionModel;
  }

  private hashToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  private equalHashes(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  }

  async createSession(user: UserDocument, existingFamilyId?: string): Promise<IssuedTokens> {
    const model = this.requireModel();
    const sessionId = crypto.randomUUID();
    const familyId = existingFamilyId ?? crypto.randomUUID();
    const userId = String(user._id);

    const accessToken = await this.tokenService.signAccessToken({
      sub: userId,
      role: user.role,
      sid: sessionId,
    });

    const refreshToken = await this.tokenService.signRefreshToken({
      sub: userId,
      role: user.role,
      sid: sessionId,
      fam: familyId,
    });

    await model.create({
      sessionId,
      familyId,
      userId: user._id as Types.ObjectId,
      role: user.role,
      tokenHash: this.hashToken(refreshToken),
      expiresAt: new Date(Date.now() + this.tokenService.getRefreshTtlMs()),
      revokedAt: null,
      revokedReason: null,
      replacedBySessionId: null,
    });

    return { accessToken, refreshToken, sessionId };
  }

  async isSessionActive(sessionId: string): Promise<boolean> {
    const model = this.requireModel();
    const session = await model.findOne({ sessionId }).exec();
    if (!session) return false;
    if (session.revokedAt !== null) return false;
    return session.expiresAt > new Date();
  }

  async rotateRefreshToken(rawRefreshToken: string): Promise<{
    user: UserDocument;
    tokens: IssuedTokens;
  }> {
    const model = this.requireModel();
    const payload = await this.tokenService.verifyRefreshToken(rawRefreshToken);

    const session = await model.findOne({ sessionId: payload.sid }).exec();
    if (!session || session.expiresAt <= new Date()) {
      throw new UnauthorizedException("Refresh session has expired or does not exist.");
    }

    if (session.revokedAt !== null) {
      await this.revokeFamily(session.familyId, "REFRESH_TOKEN_REUSE_DETECTED");
      throw new UnauthorizedException("Refresh token reuse detected. Session family revoked.");
    }

    const incomingHash = this.hashToken(rawRefreshToken);
    if (!this.equalHashes(incomingHash, session.tokenHash)) {
      await this.revokeFamily(session.familyId, "REFRESH_TOKEN_HASH_MISMATCH");
      throw new UnauthorizedException("Invalid refresh token.");
    }

    const user = await this.usersService.findById(String(session.userId));
    if (
      !user ||
      user.status !== AccountStatus.ACTIVE ||
      user.role !== session.role ||
      user.role !== payload.role
    ) {
      await this.revokeFamily(session.familyId, "ACCOUNT_UNAVAILABLE_OR_ROLE_MISMATCH");
      throw new UnauthorizedException("Account is unavailable or unauthorized.");
    }

    const nextSessionId = crypto.randomUUID();
    const now = new Date();
    const revokeResult = await model
      .updateOne(
        { sessionId: session.sessionId, revokedAt: null },
        {
          $set: {
            revokedAt: now,
            revokedReason: "ROTATED",
            replacedBySessionId: nextSessionId,
          },
        },
      )
      .exec();

    if (revokeResult.modifiedCount === 0) {
      await this.revokeFamily(session.familyId, "CONCURRENT_REFRESH_REUSE");
      throw new UnauthorizedException("Refresh token reuse detected. Session family revoked.");
    }

    const userId = String(user._id);
    const accessToken = await this.tokenService.signAccessToken({
      sub: userId,
      role: user.role,
      sid: nextSessionId,
    });
    const refreshToken = await this.tokenService.signRefreshToken({
      sub: userId,
      role: user.role,
      sid: nextSessionId,
      fam: session.familyId,
    });

    await model.create({
      sessionId: nextSessionId,
      familyId: session.familyId,
      userId: user._id as Types.ObjectId,
      role: user.role,
      tokenHash: this.hashToken(refreshToken),
      expiresAt: new Date(Date.now() + this.tokenService.getRefreshTtlMs()),
      revokedAt: null,
      revokedReason: null,
      replacedBySessionId: null,
    });

    return {
      user,
      tokens: { accessToken, refreshToken, sessionId: nextSessionId },
    };
  }

  async revokeSession(sessionId: string, reason = "LOGOUT"): Promise<void> {
    if (!this.sessionModel) return;
    await this.sessionModel
      .updateOne(
        { sessionId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: reason } },
      )
      .exec();
  }

  async revokeFamily(familyId: string, reason: string): Promise<void> {
    if (!this.sessionModel) return;
    await this.sessionModel
      .updateMany(
        { familyId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: reason } },
      )
      .exec();
  }

  async revokeAllUserSessions(userId: string, reason: string, role?: Role): Promise<void> {
    if (!this.sessionModel) return;
    await this.sessionModel
      .updateMany(
        {
          userId: new Types.ObjectId(userId),
          revokedAt: null,
          ...(role ? { role } : {}),
        },
        { $set: { revokedAt: new Date(), revokedReason: reason } },
      )
      .exec();
  }

  async deleteAllUserSessions(userId: string): Promise<number> {
    if (!this.sessionModel) return 0;
    const result = await this.sessionModel
      .deleteMany({ userId: new Types.ObjectId(userId) })
      .exec();
    return Number(result.deletedCount ?? 0);
  }
}
