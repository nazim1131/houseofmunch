import { Inject, Injectable } from "@nestjs/common";
import type { OrderNotificationEventType } from "../notifications/schemas/notification-log.schema";
import type { OrderView } from "../orders/orders.service";
import { EMAIL_PROVIDER_TOKEN, EmailProvider } from "./email-provider.interface";
import { buildOrderLifecycleEmail } from "./order-email.templates";
import { buildContactInquiryEmail } from "./contact-email.template";
import { buildPasswordResetOtpEmail, buildVerificationOtpEmail } from "./otp-email.template";

@Injectable()
export class EmailService {
  constructor(@Inject(EMAIL_PROVIDER_TOKEN) private readonly provider: EmailProvider) {}

  isConfigured(): boolean {
    return this.provider.isConfigured();
  }

  async sendVerificationOtp(input: {
    toEmail: string;
    recipientName: string;
    code: string;
    expirySeconds: number;
  }): Promise<void> {
    const expiryMinutes = Math.max(1, Math.round(input.expirySeconds / 60));
    const template = buildVerificationOtpEmail({
      recipientName: input.recipientName,
      code: input.code,
      expiryMinutes,
    });
    await this.provider.sendTransactionalEmail({
      toEmail: input.toEmail,
      toName: input.recipientName,
      ...template,
    });
  }

  async sendPasswordResetOtp(input: {
    toEmail: string;
    recipientName: string;
    code: string;
    expirySeconds: number;
  }): Promise<void> {
    const expiryMinutes = Math.max(1, Math.round(input.expirySeconds / 60));
    const template = buildPasswordResetOtpEmail({
      recipientName: input.recipientName,
      code: input.code,
      expiryMinutes,
    });
    await this.provider.sendTransactionalEmail({
      toEmail: input.toEmail,
      toName: input.recipientName,
      ...template,
    });
  }

  async sendOrderLifecycleEmail(input: {
    eventType: OrderNotificationEventType;
    order: OrderView;
    reason?: string;
    refundId?: string;
    refundAmountPaise?: number;
  }): Promise<void> {
    if (!input.order.customer.email?.trim()) {
      return;
    }
    const template = buildOrderLifecycleEmail(input);
    await this.provider.sendTransactionalEmail({
      toEmail: input.order.customer.email.trim(),
      toName: input.order.customer.name,
      ...template,
    });
  }

  async sendContactInquiryEmail(input: {
    toEmail: string;
    inquiryId: string;
    name: string;
    phone: string;
    orderId?: string;
    message: string;
    submittedAt: Date;
  }): Promise<void> {
    const template = buildContactInquiryEmail({
      inquiryId: input.inquiryId,
      name: input.name,
      phone: input.phone,
      orderId: input.orderId,
      message: input.message,
      submittedAt: input.submittedAt,
    });
    await this.provider.sendTransactionalEmail({
      toEmail: input.toEmail.trim(),
      toName: "House Of Munch Support",
      ...template,
    });
  }
}
