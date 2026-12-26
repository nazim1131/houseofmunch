import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { EmailService } from "../email/email.service";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import type { OrderView } from "../orders/orders.service";
import { SMS_PROVIDER_TOKEN, type SmsProvider } from "../sms/sms-provider.interface";
import { UsersService } from "../users/users.service";
import { FcmProviderService } from "./fcm-provider.service";
import { InAppNotificationsService } from "./in-app-notifications.service";
import { buildApprovedNotificationTemplate } from "./notification-templates";
import { PushTokensService } from "./push-tokens.service";
import {
  type NotificationChannel,
  NotificationLog,
  type NotificationLogDocument,
  type OrderNotificationEventType,
} from "./schemas/notification-log.schema";
import { WHATSAPP_PROVIDER_TOKEN, type WhatsappProvider } from "./whatsapp-provider.interface";

const MAX_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = process.env.NODE_ENV === "test" ? 0 : 200;

function isMongoDuplicateError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : "Delivery error";
  return raw.slice(0, 240);
}

export interface NotificationDispatchSummary {
  email: "SENT" | "DUPLICATE" | "SKIPPED_UNCONFIGURED" | "SKIPPED_OPT_OUT" | "FAILED";
  sms: "SENT" | "DUPLICATE" | "SKIPPED_UNCONFIGURED" | "SKIPPED_OPT_OUT" | "FAILED";
  whatsapp: "SENT" | "DUPLICATE" | "SKIPPED_UNCONFIGURED" | "SKIPPED_OPT_OUT" | "FAILED";
  push?: "SENT" | "DUPLICATE" | "SKIPPED_UNCONFIGURED" | "SKIPPED_OPT_OUT" | "FAILED";
}

@Injectable()
export class NotificationDispatcherService {
  private readonly logger = new Logger(NotificationDispatcherService.name);
  private readonly fallbackDedupeKeys = new Set<string>();

  constructor(
    @Optional()
    @InjectModel(NotificationLog.name)
    private readonly logModel: Model<NotificationLogDocument> | null,
    private readonly emailService: EmailService,
    @Inject(SMS_PROVIDER_TOKEN)
    private readonly smsProvider: SmsProvider,
    @Inject(WHATSAPP_PROVIDER_TOKEN)
    private readonly whatsappProvider: WhatsappProvider,
    @Optional()
    private readonly usersService?: UsersService,
    @Optional()
    private readonly inAppNotificationsService?: InAppNotificationsService,
    @Optional()
    private readonly fcmProvider?: FcmProviderService,
    @Optional()
    private readonly pushTokensService?: PushTokensService,
  ) {}

  async dispatchOrderEvent(input: {
    eventType: OrderNotificationEventType;
    order: OrderView;
    dedupeKeySuffix?: string;
    meta?: {
      reason?: string;
      refundId?: string;
      refundAmountPaise?: number;
    };
  }): Promise<NotificationDispatchSummary> {
    const template = buildApprovedNotificationTemplate({
      eventType: input.eventType,
      order: input.order,
      reason: input.meta?.reason,
      refundId: input.meta?.refundId,
      refundAmountPaise: input.meta?.refundAmountPaise,
    });

    const suffix = input.dedupeKeySuffix ? `:${input.dedupeKeySuffix}` : "";
    const baseKey = `${input.eventType}:${input.order._id}${suffix}`;

    let smsOptedIn = true;
    let whatsappOptedIn = true;
    if (this.usersService && input.order.customerId) {
      const customer = await this.usersService.findById(input.order.customerId).catch(() => null);
      if (customer) {
        smsOptedIn = Boolean(customer.notificationPreferences?.smsOptIn);
        whatsappOptedIn = Boolean(customer.notificationPreferences?.whatsappOptIn);
      }
    }

    const shouldSendOwnerNewOrderPush =
      input.eventType === "PAYMENT_CONFIRMED" &&
      input.order.status === OrderLifecycleStatus.PENDING_ACCEPTANCE &&
      input.order.paymentStatus === OrderPaymentStatus.PAID;

    const ownerPushTokens =
      shouldSendOwnerNewOrderPush && this.fcmProvider?.isConfigured() && this.pushTokensService
        ? await this.pushTokensService.listActiveOwnerTokens().catch(() => [])
        : [];

    const [[email, sms, whatsapp], push] = await Promise.all([
      Promise.all([
        this.dispatchChannel({
          idempotencyKey: `EMAIL:${baseKey}`,
          channel: "EMAIL",
          eventType: input.eventType,
          order: input.order,
          templateId: `email_${template.templateId}`,
          optedIn: true,
          configured:
            this.emailService.isConfigured() && Boolean(input.order.customer.email?.trim()),
          deliver: () =>
            this.emailService.sendOrderLifecycleEmail({
              eventType: input.eventType,
              order: input.order,
              reason: input.meta?.reason,
              refundId: input.meta?.refundId,
              refundAmountPaise: input.meta?.refundAmountPaise,
            }),
        }),
        this.dispatchChannel({
          idempotencyKey: `SMS:${baseKey}`,
          channel: "SMS",
          eventType: input.eventType,
          order: input.order,
          templateId: template.templateId,
          optedIn: smsOptedIn,
          configured:
            this.smsProvider.isConfigured() && Boolean(input.order.customer.phone?.trim()),
          deliver: () =>
            this.smsProvider.sendTransactionalSms({
              phone: input.order.customer.phone,
              templateId: template.templateId,
              message: template.smsMessage,
              variables: template.variables,
            }),
        }),
        this.dispatchChannel({
          idempotencyKey: `WHATSAPP:${baseKey}`,
          channel: "WHATSAPP",
          eventType: input.eventType,
          order: input.order,
          templateId: template.templateId,
          optedIn: whatsappOptedIn,
          configured:
            this.whatsappProvider.isConfigured() && Boolean(input.order.customer.phone?.trim()),
          deliver: () =>
            this.whatsappProvider.sendTemplateMessage({
              phone: input.order.customer.phone,
              templateId: template.templateId,
              bodyParameters: template.whatsappParameters,
            }),
        }),
      ]),
      shouldSendOwnerNewOrderPush
        ? this.dispatchChannel({
            idempotencyKey: `PUSH:${baseKey}`,
            channel: "PUSH",
            eventType: input.eventType,
            order: input.order,
            templateId: "push_new_order_alert",
            optedIn: true,
            configured: Boolean(this.fcmProvider?.isConfigured()) && ownerPushTokens.length > 0,
            deliver: async () => {
              const result = await this.fcmProvider!.sendOrderAlert(ownerPushTokens, {
                type: "NEW_ORDER",
                orderId: input.order._id,
                orderNumber: input.order.orderNumber,
                totalRupees: input.order.total,
                customerName: input.order.customer.name,
                status: input.order.status,
              });
              if (result.invalidTokens.length > 0 && this.pushTokensService) {
                await this.pushTokensService.deactivateInvalidTokens(result.invalidTokens);
              }
              if (result.successCount === 0 && result.failureCount > 0) {
                throw new Error("All FCM deliveries failed for active Owner tokens.");
              }
            },
          })
        : Promise.resolve(undefined),
      this.inAppNotificationsService?.recordOrderEventNotification({
        eventType: input.eventType,
        order: input.order,
        dedupeKeySuffix: input.dedupeKeySuffix,
        meta: input.meta,
      }) ?? Promise.resolve(),
    ]);

    return {
      email,
      sms,
      whatsapp,
      ...(push !== undefined ? { push } : {}),
    };
  }

  private async dispatchChannel(input: {
    idempotencyKey: string;
    channel: NotificationChannel;
    eventType: OrderNotificationEventType;
    order: OrderView;
    templateId: string;
    optedIn: boolean;
    configured: boolean;
    deliver: () => Promise<void>;
  }): Promise<"SENT" | "DUPLICATE" | "SKIPPED_UNCONFIGURED" | "SKIPPED_OPT_OUT" | "FAILED"> {
    let logDoc: NotificationLogDocument | null = null;
    const initialStatus = !input.optedIn
      ? "SKIPPED_OPT_OUT"
      : input.configured
        ? "PENDING"
        : "SKIPPED_UNCONFIGURED";

    if (this.logModel) {
      try {
        logDoc = await this.logModel.create({
          idempotencyKey: input.idempotencyKey,
          channel: input.channel,
          eventType: input.eventType,
          orderId: input.order._id,
          orderNumber: input.order.orderNumber,
          templateId: input.templateId,
          status: initialStatus,
          attempts: 0,
        });
      } catch (err) {
        if (isMongoDuplicateError(err)) {
          return "DUPLICATE";
        }
        this.logger.warn(
          `Unable to persist notification idempotency log for ${input.idempotencyKey}.`,
        );
        return "FAILED";
      }
    } else {
      if (this.fallbackDedupeKeys.has(input.idempotencyKey)) {
        return "DUPLICATE";
      }
      this.fallbackDedupeKeys.add(input.idempotencyKey);
      if (this.fallbackDedupeKeys.size > 2000) {
        this.fallbackDedupeKeys.clear();
      }
    }

    if (!input.optedIn) {
      return "SKIPPED_OPT_OUT";
    }

    if (!input.configured) {
      return "SKIPPED_UNCONFIGURED";
    }

    let lastError = "";
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      try {
        await input.deliver();
        if (logDoc) {
          logDoc.status = "SENT";
          logDoc.attempts = attempt;
          logDoc.sentAt = new Date();
          logDoc.lastError = undefined;
          await logDoc.save();
        }
        return "SENT";
      } catch (err) {
        lastError = sanitizeErrorMessage(err);
        if (attempt < MAX_ATTEMPTS) {
          await sleep(BASE_RETRY_DELAY_MS * attempt);
        }
      }
    }

    this.logger.warn(
      `Notification delivery failed after ${MAX_ATTEMPTS} attempts (${input.channel} ${input.eventType} #${input.order.orderNumber}).`,
    );

    if (logDoc) {
      logDoc.status = "FAILED";
      logDoc.attempts = MAX_ATTEMPTS;
      logDoc.lastError = lastError;
      await logDoc.save();
    }

    return "FAILED";
  }
}
