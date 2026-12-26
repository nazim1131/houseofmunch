import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { EmailService } from "../email/email.service";
import { SettingsService } from "../settings/settings.service";
import type { CreateContactInquiryDto } from "./dto/create-contact-inquiry.dto";
import {
  ContactInquiry,
  type ContactInquiryDocument,
  type ContactInquiryStatus,
  type ContactNotificationStatus,
} from "./schemas/contact-inquiry.schema";

const INDIAN_MOBILE_RE = /^(?:(?:\+?91)|0)?([6-9]\d{9})$/;
const DUPLICATE_WINDOW_MS = 60_000;
const MAX_EMAIL_ATTEMPTS = 3;
const RETRY_DELAY_MS = process.env.NODE_ENV === "test" ? 0 : 200;

export function normalizeIndianMobile(raw: string): string {
  const stripped = raw.replace(/[\s().-]+/g, "");
  const normalizedPrefix = stripped.startsWith("00") ? `+${stripped.slice(2)}` : stripped;
  const match = INDIAN_MOBILE_RE.exec(normalizedPrefix);
  if (!match?.[1]) {
    throw new BadRequestException(
      "Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210).",
    );
  }
  return `+91${match[1]}`;
}

function normalizeOptionalOrderId(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/^#/, "").toUpperCase();
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : "Email delivery failed.";
  return raw.slice(0, 240);
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface SubmitContactInquiryResponse {
  inquiryId: string;
  status: ContactInquiryStatus;
  notificationStatus: ContactNotificationStatus;
  emailSent: boolean;
  submittedAt: string;
  message: string;
}

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);

  constructor(
    @Optional()
    @InjectModel(ContactInquiry.name)
    private readonly inquiryModel: Model<ContactInquiryDocument> | null,
    private readonly settingsService: SettingsService,
    private readonly emailService: EmailService,
  ) {}

  private requireModel(): Model<ContactInquiryDocument> {
    if (!this.inquiryModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.inquiryModel;
  }

  private toResponse(doc: ContactInquiryDocument): SubmitContactInquiryResponse {
    const emailSent = doc.notificationStatus === "SENT";
    let message =
      "Your message has been submitted successfully. Our kitchen team will get back to you soon.";

    if (doc.notificationStatus === "SKIPPED_UNCONFIGURED") {
      message =
        "Your inquiry has been saved, though automated email notification is unavailable until support email delivery is configured.";
    } else if (doc.notificationStatus === "FAILED") {
      message =
        "Your inquiry has been saved, though automated email notification failed right now. Our team can still review your inquiry.";
    }

    return {
      inquiryId: String(doc._id),
      status: doc.status,
      notificationStatus: doc.notificationStatus,
      emailSent,
      submittedAt: new Date(doc.submittedAt).toISOString(),
      message,
    };
  }

  async submitInquiry(
    dto: CreateContactInquiryDto,
    rawIdempotencyKey?: string,
  ): Promise<SubmitContactInquiryResponse> {
    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException("Enter your name.");
    }

    const normalizedPhone = normalizeIndianMobile(dto.phone);
    const normalizedOrderId = normalizeOptionalOrderId(dto.orderId);
    const message = dto.message.trim();
    if (!message) {
      throw new BadRequestException("Enter your message.");
    }
    if (message.length > 500) {
      throw new BadRequestException("Keep your message within 500 characters.");
    }

    const model = this.requireModel();

    const idempotencyKey = rawIdempotencyKey?.trim()
      ? rawIdempotencyKey.trim().slice(0, 128)
      : undefined;

    if (idempotencyKey) {
      const existingByKey = await model.findOne({ idempotencyKey }).exec();
      if (existingByKey) {
        return this.toResponse(existingByKey);
      }
    }

    // Also guard against rapid duplicate submissions with the same phone and exact message.
    const recentThreshold = new Date(Date.now() - DUPLICATE_WINDOW_MS);
    const existingRecent = await model
      .findOne({
        phone: normalizedPhone,
        message,
        submittedAt: { $gte: recentThreshold },
      })
      .exec();
    if (existingRecent) {
      return this.toResponse(existingRecent);
    }

    const submittedAt = new Date();

    // Persist inquiry BEFORE attempting email delivery so notifications never cause data loss.
    const saved = await model.create({
      name,
      phone: normalizedPhone,
      ...(normalizedOrderId ? { orderId: normalizedOrderId } : {}),
      message,
      status: "NEW",
      notificationStatus: "PENDING",
      notificationAttempts: 0,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      submittedAt,
    });

    const publicSettings = await this.settingsService.getPublicStatus(submittedAt);
    const supportEmail = publicSettings.supportEmail?.trim().toLowerCase() ?? "";

    if (!supportEmail) {
      saved.notificationStatus = "SKIPPED_UNCONFIGURED";
      saved.notificationError = "Store support email address is not configured in Store Settings.";
      await saved.save();
      this.logger.warn(
        `Inquiry inquiryId=${String(saved._id)} saved with notificationStatus=SKIPPED_UNCONFIGURED (supportEmail missing).`,
      );
      return this.toResponse(saved);
    }

    if (!this.emailService.isConfigured()) {
      saved.notificationStatus = "SKIPPED_UNCONFIGURED";
      saved.notificationRecipient = supportEmail;
      saved.notificationError = "Email delivery provider (Brevo) is not configured.";
      await saved.save();
      this.logger.warn(
        `Inquiry inquiryId=${String(saved._id)} saved with notificationStatus=SKIPPED_UNCONFIGURED (email provider unconfigured).`,
      );
      return this.toResponse(saved);
    }

    saved.notificationRecipient = supportEmail;

    let lastError = "";
    for (let attempt = 1; attempt <= MAX_EMAIL_ATTEMPTS; attempt += 1) {
      try {
        await this.emailService.sendContactInquiryEmail({
          toEmail: supportEmail,
          inquiryId: String(saved._id),
          name,
          phone: normalizedPhone,
          ...(normalizedOrderId ? { orderId: normalizedOrderId } : {}),
          message,
          submittedAt,
        });

        saved.notificationStatus = "SENT";
        saved.notificationAttempts = attempt;
        saved.notificationSentAt = new Date();
        saved.notificationError = undefined;
        await saved.save();

        this.logger.log(
          `Inquiry inquiryId=${String(saved._id)} saved and notificationStatus=SENT (attempts=${attempt}).`,
        );
        return this.toResponse(saved);
      } catch (err) {
        lastError = sanitizeErrorMessage(err);
        if (attempt < MAX_EMAIL_ATTEMPTS) {
          await sleep(RETRY_DELAY_MS * attempt);
        }
      }
    }

    saved.notificationStatus = "FAILED";
    saved.notificationAttempts = MAX_EMAIL_ATTEMPTS;
    saved.notificationError = lastError;
    await saved.save();

    this.logger.warn(
      `Inquiry inquiryId=${String(saved._id)} saved but email notificationStatus=FAILED after ${MAX_EMAIL_ATTEMPTS} attempts.`,
    );

    return this.toResponse(saved);
  }
}
