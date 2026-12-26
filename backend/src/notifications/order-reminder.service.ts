import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import * as crypto from "node:crypto";
import { Model, type Types } from "mongoose";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import { Order, type OrderDocument } from "../orders/schemas/order.schema";
import { FcmProviderService } from "./fcm-provider.service";
import { PushTokensService } from "./push-tokens.service";
import { NotificationLog, type NotificationLogDocument } from "./schemas/notification-log.schema";

const DEFAULT_MAX_REMINDERS = 3;
const INITIAL_GRACE_MS = 120_000; // 2 minutes after order creation
const REMINDER_INTERVAL_MS = 180_000; // 3 minutes between reminders
const CLAIM_LEASE_MS = 60_000; // 60-second lease for crash recovery
const TICK_INTERVAL_MS = 60_000;
const MAX_ORDERS_PER_TICK = 25;

@Injectable()
export class OrderReminderService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderReminderService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private tickInProgress = false;

  constructor(
    @Optional()
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument> | null,
    @Optional()
    @InjectModel(NotificationLog.name)
    private readonly logModel: Model<NotificationLogDocument> | null,
    private readonly fcmProvider: FcmProviderService,
    private readonly pushTokensService: PushTokensService,
  ) {}

  onModuleInit(): void {
    const enabled = (process.env.ORDER_ALERT_REMINDER_ENABLED ?? "true").toLowerCase() !== "false";
    if (!enabled || process.env.NODE_ENV === "test") {
      return;
    }
    this.timer = setInterval(() => {
      void this.processDueReminders().catch(() => {
        this.logger.warn("Scheduled order reminder tick encountered an error.");
      });
    }, TICK_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private resolveMaxReminders(): number {
    const raw = Number(process.env.ORDER_ALERT_REMINDER_MAX_COUNT ?? DEFAULT_MAX_REMINDERS);
    if (!Number.isFinite(raw)) return DEFAULT_MAX_REMINDERS;
    return Math.max(1, Math.min(10, Math.floor(raw)));
  }

  private async releaseClaimWithoutIncrement(
    orderId: Types.ObjectId | string,
    claimToken: string,
  ): Promise<void> {
    if (!this.orderModel) return;
    await this.orderModel
      .updateOne(
        { _id: orderId, ownerAlertClaimToken: claimToken },
        {
          $set: {
            ownerAlertClaimStatus: "IDLE",
            ownerAlertClaimToken: null,
            ownerAlertClaimedAt: null,
            ownerAlertClaimExpiresAt: null,
          },
        },
      )
      .exec();
  }

  /**
   * Atomically claims eligible unaccepted paid orders using a time-bounded lease,
   * sends an FCM reminder, and increments `ownerAlertReminderCount` only after delivery succeeds.
   */
  async processDueReminders(now: Date = new Date()): Promise<{
    claimed: number;
    sent: number;
    failed: number;
  }> {
    if (!this.orderModel || !this.fcmProvider.isConfigured()) {
      return { claimed: 0, sent: 0, failed: 0 };
    }
    if (this.tickInProgress) {
      return { claimed: 0, sent: 0, failed: 0 };
    }

    this.tickInProgress = true;
    let claimedCount = 0;
    let sentCount = 0;
    let failedCount = 0;
    const attemptedOrderIds: Array<Types.ObjectId | string> = [];

    try {
      const maxReminders = this.resolveMaxReminders();
      const initialCutoff = new Date(now.getTime() - INITIAL_GRACE_MS);
      const repeatCutoff = new Date(now.getTime() - REMINDER_INTERVAL_MS);

      for (let i = 0; i < MAX_ORDERS_PER_TICK; i += 1) {
        const claimToken = crypto.randomUUID();
        const leaseExpiresAt = new Date(now.getTime() + CLAIM_LEASE_MS);

        const claimed = (await this.orderModel
          .findOneAndUpdate(
            {
              ...(attemptedOrderIds.length > 0 ? { _id: { $nin: attemptedOrderIds } } : {}),
              status: OrderLifecycleStatus.PENDING_ACCEPTANCE,
              paymentStatus: OrderPaymentStatus.PAID,
              isArchived: { $ne: true },
              ownerAlertReminderCount: { $lt: maxReminders },
              createdAt: { $lte: initialCutoff },
              $and: [
                {
                  $or: [
                    { lastOwnerAlertReminderAt: { $exists: false } },
                    { lastOwnerAlertReminderAt: null },
                    { lastOwnerAlertReminderAt: { $lte: repeatCutoff } },
                  ],
                },
                {
                  $or: [
                    { ownerAlertClaimExpiresAt: { $exists: false } },
                    { ownerAlertClaimExpiresAt: null },
                    { ownerAlertClaimExpiresAt: { $lte: now } },
                  ],
                },
              ],
            },
            {
              $set: {
                ownerAlertClaimStatus: "CLAIMED",
                ownerAlertClaimToken: claimToken,
                ownerAlertClaimedAt: now,
                ownerAlertClaimExpiresAt: leaseExpiresAt,
              },
            },
            { sort: { createdAt: 1 }, returnDocument: "after" },
          )
          .exec()) as OrderDocument | null;

        if (!claimed) {
          break;
        }

        attemptedOrderIds.push(claimed._id);
        claimedCount += 1;
        const reminderNumber = (claimed.ownerAlertReminderCount ?? 0) + 1;

        try {
          const tokens = await this.pushTokensService.listActiveOwnerTokens();
          if (tokens.length === 0) {
            await this.releaseClaimWithoutIncrement(claimed._id, claimToken);
            continue;
          }

          const result = await this.fcmProvider.sendOrderAlert(tokens, {
            type: "NEW_ORDER_REMINDER",
            orderId: String(claimed._id),
            orderNumber: claimed.orderNumber,
            totalRupees: claimed.total,
            customerName: claimed.customer?.name ?? "Customer",
            status: claimed.status,
            reminderNumber,
          });

          if (result.invalidTokens.length > 0) {
            await this.pushTokensService.deactivateInvalidTokens(result.invalidTokens);
          }

          if (result.successCount > 0) {
            await this.orderModel
              .updateOne(
                {
                  _id: claimed._id,
                  ownerAlertClaimToken: claimToken,
                  status: OrderLifecycleStatus.PENDING_ACCEPTANCE,
                },
                {
                  $inc: { ownerAlertReminderCount: 1 },
                  $set: {
                    lastOwnerAlertReminderAt: now,
                    ownerAlertClaimStatus: "IDLE",
                    ownerAlertClaimToken: null,
                    ownerAlertClaimedAt: null,
                    ownerAlertClaimExpiresAt: null,
                  },
                },
              )
              .exec();

            if (this.logModel) {
              await this.logModel
                .create({
                  idempotencyKey: `PUSH:NEW_ORDER_REMINDER:${String(claimed._id)}:${reminderNumber}`,
                  channel: "PUSH",
                  eventType: "NEW_ORDER_REMINDER",
                  orderId: String(claimed._id),
                  orderNumber: claimed.orderNumber,
                  templateId: "push_new_order_reminder",
                  status: "SENT",
                  attempts: 1,
                  sentAt: now,
                })
                .catch(() => undefined);
            }

            sentCount += 1;
          } else {
            await this.releaseClaimWithoutIncrement(claimed._id, claimToken);
            failedCount += 1;
          }
        } catch {
          await this.releaseClaimWithoutIncrement(claimed._id, claimToken);
          failedCount += 1;
          this.logger.warn(
            `Order reminder #${reminderNumber} failed for #${claimed.orderNumber}; claim released for retry.`,
          );
        }
      }
    } finally {
      this.tickInProgress = false;
    }

    return { claimed: claimedCount, sent: sentCount, failed: failedCount };
  }
}
