import {
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/mongoose";
import * as crypto from "node:crypto";
import { Model } from "mongoose";
import { normalizeEmail } from "../../common/utils/phone.util";
import { EmailService } from "../../email/email.service";
import { OtpChallenge, OtpChallengeDocument, OtpPurpose } from "../schemas/otp-challenge.schema";

const ROLLING_WINDOW_MS = 15 * 60_000;
const MAX_REQUESTS_PER_EMAIL_WINDOW = 5;

@Injectable()
export class OtpService {
  constructor(
    @Optional()
    @InjectModel(OtpChallenge.name)
    private readonly otpModel: Model<OtpChallengeDocument> | null,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {}

  private requireModel(): Model<OtpChallengeDocument> {
    if (!this.otpModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.otpModel;
  }

  assertEmailConfigured(): void {
    if (!this.emailService.isConfigured()) {
      throw new ServiceUnavailableException(
        "Email delivery service is not configured yet. Configure Brevo credentials to send OTP emails.",
      );
    }
  }

  private hashOtp(email: string, purpose: OtpPurpose, code: string, salt: string): string {
    const pepper = (this.configService.get<string>("auth.jwtAccessSecret") ?? "").trim();
    if (pepper.length < 32) {
      throw new InternalServerErrorException("OTP security secret is not configured.");
    }
    return crypto
      .createHmac("sha256", `${pepper}:${salt}`)
      .update(`${email}:${purpose}:${code}`)
      .digest("hex");
  }

  private constantTimeEqualHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  }

  async issueOtp(rawEmail: string, recipientName: string, purpose: OtpPurpose): Promise<void> {
    const model = this.requireModel();
    const email = normalizeEmail(rawEmail);

    this.assertEmailConfigured();

    const now = new Date();
    const latest = await model.findOne({ email, purpose }).sort({ createdAt: -1 }).exec();
    if (latest && latest.resendAvailableAt > now && !latest.invalidated && !latest.consumedAt) {
      const waitSeconds = Math.max(
        1,
        Math.ceil((latest.resendAvailableAt.getTime() - now.getTime()) / 1000),
      );
      throw new HttpException(
        `Please wait ${waitSeconds} seconds before requesting another OTP.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const windowStart = new Date(now.getTime() - ROLLING_WINDOW_MS);
    const recentCount = await model
      .countDocuments({ email, purpose, createdAt: { $gte: windowStart } })
      .exec();
    if (recentCount >= MAX_REQUESTS_PER_EMAIL_WINDOW) {
      throw new HttpException(
        "Too many OTP requests for this email address. Please try again later.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const expirySeconds = this.configService.get<number>("auth.otpExpirySeconds") ?? 300;
    const cooldownSeconds = this.configService.get<number>("auth.otpResendCooldownSeconds") ?? 60;
    const maxAttempts = this.configService.get<number>("auth.otpMaxAttempts") ?? 5;

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
    const salt = crypto.randomBytes(16).toString("hex");
    const codeHash = this.hashOtp(email, purpose, code, salt);

    await model
      .updateMany(
        { email, purpose, invalidated: false, consumedAt: null },
        { $set: { invalidated: true } },
      )
      .exec();

    const challenge = await model.create({
      email,
      purpose,
      codeHash,
      salt,
      expiresAt: new Date(now.getTime() + expirySeconds * 1000),
      resendAvailableAt: new Date(now.getTime() + cooldownSeconds * 1000),
      attempts: 0,
      maxAttempts,
      invalidated: false,
      consumedAt: null,
    });

    try {
      if (purpose === "PASSWORD_RESET") {
        await this.emailService.sendPasswordResetOtp({
          toEmail: email,
          recipientName,
          code,
          expirySeconds,
        });
      } else {
        await this.emailService.sendVerificationOtp({
          toEmail: email,
          recipientName,
          code,
          expirySeconds,
        });
      }
    } catch (error) {
      await model.deleteOne({ _id: challenge._id }).exec();
      throw error;
    }
  }

  async verifyOtp(
    rawEmail: string,
    code: string,
    expectedPurpose: OtpPurpose,
  ): Promise<OtpChallengeDocument> {
    const model = this.requireModel();
    const email = normalizeEmail(rawEmail);
    const now = new Date();

    const challenge = await model
      .findOne({ email, purpose: expectedPurpose, invalidated: false, consumedAt: null })
      .sort({ createdAt: -1 })
      .exec();

    if (!challenge) {
      throw new UnauthorizedException(
        "Verification code is invalid or has expired. Request a new code.",
      );
    }

    if (now > challenge.expiresAt) {
      await model.updateOne({ _id: challenge._id }, { $set: { invalidated: true } }).exec();
      throw new UnauthorizedException("Verification code has expired. Request a new code.");
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      await model.updateOne({ _id: challenge._id }, { $set: { invalidated: true } }).exec();
      throw new HttpException(
        "Maximum verification attempts exceeded. Please request a new code.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const updatedAttempts = await model
      .findOneAndUpdate(
        {
          _id: challenge._id,
          purpose: expectedPurpose,
          invalidated: false,
          consumedAt: null,
          attempts: { $lt: challenge.maxAttempts },
        },
        { $inc: { attempts: 1 } },
        { new: true },
      )
      .exec();

    if (!updatedAttempts) {
      throw new HttpException(
        "Maximum verification attempts exceeded. Please request a new code.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const candidateHash = this.hashOtp(email, expectedPurpose, code.trim(), challenge.salt);
    if (!this.constantTimeEqualHex(candidateHash, challenge.codeHash)) {
      if (updatedAttempts.attempts >= updatedAttempts.maxAttempts) {
        await model.updateOne({ _id: challenge._id }, { $set: { invalidated: true } }).exec();
        throw new HttpException(
          "Maximum verification attempts exceeded. Please request a new code.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new UnauthorizedException("Invalid verification code.");
    }

    const consumed = await model
      .findOneAndUpdate(
        { _id: challenge._id, purpose: expectedPurpose, consumedAt: null, invalidated: false },
        { $set: { consumedAt: now } },
        { new: true },
      )
      .exec();

    if (!consumed) {
      throw new UnauthorizedException("Verification code has already been used.");
    }

    return consumed;
  }
}
