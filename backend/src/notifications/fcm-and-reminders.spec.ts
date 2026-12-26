import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import type { EmailService } from "../email/email.service";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import type { OrderView } from "../orders/orders.service";
import type { SmsProvider } from "../sms/sms-provider.interface";
import { FcmProviderService, type FcmMessagingClient } from "./fcm-provider.service";
import type { InAppNotificationsService } from "./in-app-notifications.service";
import { NotificationDispatcherService } from "./notification-dispatcher.service";
import { OrderReminderService } from "./order-reminder.service";
import { PushTokensService } from "./push-tokens.service";
import type { WhatsappProvider } from "./whatsapp-provider.interface";

function buildOrderView(overrides: Partial<OrderView> = {}): OrderView {
  return {
    _id: "order-obj-1",
    id: "HOM-9001",
    orderNumber: "HOM-9001",
    customerId: "cust-1",
    customer: {
      name: "Asha",
      email: "asha@example.com",
      phone: "+919800000001",
    },
    delivery: {
      address: "Sector 12",
      landmark: "Gate 1",
      contact: "+919800000001",
    },
    manualDispatch: { booked: false },
    items: [],
    currency: "INR",
    itemsSubtotalPaise: 25000,
    addOnsSubtotalPaise: 0,
    subtotalPaise: 25000,
    deliveryFeePaise: 0,
    taxTotalPaise: 1250,
    totalPaise: 26250,
    itemsSubtotal: 250,
    addOnsSubtotal: 0,
    subtotal: 250,
    deliveryFee: 0,
    taxTotal: 12.5,
    total: 262.5,
    taxLines: [],
    orderNotes: "",
    prepMinutes: 15,
    prepExtensionMinutes: 0,
    status: OrderLifecycleStatus.PENDING_ACCEPTANCE,
    displayStatus: "New / Awaiting Acceptance",
    paymentStatus: OrderPaymentStatus.PAID,
    canCancel: true,
    ...overrides,
  };
}

function matchesQuery(doc: Record<string, unknown>, query: Record<string, unknown>): boolean {
  for (const [key, cond] of Object.entries(query)) {
    if (key === "$and" && Array.isArray(cond)) {
      if (!cond.every((sub) => matchesQuery(doc, sub as Record<string, unknown>))) return false;
      continue;
    }
    if (key === "$or" && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesQuery(doc, sub as Record<string, unknown>))) return false;
      continue;
    }
    const val = doc[key];
    if (cond && typeof cond === "object" && !Array.isArray(cond) && !(cond instanceof Date)) {
      const ops = cond as Record<string, unknown>;
      if ("$ne" in ops && val === ops.$ne) return false;
      if ("$nin" in ops && Array.isArray(ops.$nin) && ops.$nin.includes(val)) return false;
      if ("$lt" in ops && !(Number(val ?? 0) < Number(ops.$lt))) return false;
      if ("$lte" in ops) {
        const vTime = val instanceof Date ? val.getTime() : Number(val ?? 0);
        const target = ops.$lte instanceof Date ? ops.$lte.getTime() : Number(ops.$lte);
        if (val === undefined || val === null || !(vTime <= target)) return false;
      }
      if ("$exists" in ops) {
        const exists = val !== undefined;
        if (exists !== Boolean(ops.$exists)) return false;
      }
      continue;
    }
    if (val !== cond) return false;
  }
  return true;
}

function createOrderLeaseStore(initialDocs: Array<Record<string, unknown>>) {
  const docs = initialDocs.map((d) => ({ ...d }));

  return {
    docs,
    findOneAndUpdate(query: Record<string, unknown>, update: Record<string, unknown>) {
      return {
        async exec() {
          const idx = docs.findIndex((d) => matchesQuery(d, query));
          if (idx === -1) return null;
          const target = docs[idx]!;
          const setFields = (update.$set ?? {}) as Record<string, unknown>;
          for (const [k, v] of Object.entries(setFields)) {
            target[k] = v;
          }
          return { ...target };
        },
      };
    },
    updateOne(query: Record<string, unknown>, update: Record<string, unknown>) {
      return {
        async exec() {
          const target = docs.find((d) => matchesQuery(d, query));
          if (!target) return { modifiedCount: 0 };
          const incFields = (update.$inc ?? {}) as Record<string, number>;
          for (const [k, v] of Object.entries(incFields)) {
            target[k] = Number(target[k] ?? 0) + v;
          }
          const setFields = (update.$set ?? {}) as Record<string, unknown>;
          for (const [k, v] of Object.entries(setFields)) {
            target[k] = v;
          }
          return { modifiedCount: 1 };
        },
      };
    },
  };
}

describe("FCM Notification Dispatch & OrderReminderService", () => {
  let logModel: InMemoryModel;
  let tokenModel: InMemoryModel;
  let fcmProvider: FcmProviderService;
  let pushTokensService: PushTokensService;
  let mockMessaging: jest.Mocked<FcmMessagingClient>;
  let emailService: jest.Mocked<Pick<EmailService, "isConfigured" | "sendOrderLifecycleEmail">>;
  let smsProvider: jest.Mocked<SmsProvider>;
  let whatsappProvider: jest.Mocked<WhatsappProvider>;
  let inAppService: jest.Mocked<Pick<InAppNotificationsService, "recordOrderEventNotification">>;
  let dispatcher: NotificationDispatcherService;

  beforeEach(async () => {
    logModel = new InMemoryModel(["idempotencyKey"]);
    tokenModel = new InMemoryModel(["token"]);
    fcmProvider = new FcmProviderService();
    mockMessaging = {
      sendEachForMulticast: jest.fn().mockResolvedValue({
        successCount: 1,
        failureCount: 0,
        responses: [{ success: true }],
      }),
    };
    fcmProvider.setMessagingClientForTests(mockMessaging);
    pushTokensService = new PushTokensService(tokenModel as never);

    await pushTokensService.registerOwnerToken({
      userId: "owner-1",
      token: "fcm-owner-token-1234567890",
      platform: "android",
    });

    emailService = {
      isConfigured: jest.fn().mockReturnValue(true),
      sendOrderLifecycleEmail: jest.fn().mockResolvedValue(undefined),
    };
    smsProvider = {
      isConfigured: jest.fn().mockReturnValue(false),
      sendOtp: jest.fn(),
      sendTransactionalSms: jest.fn(),
    };
    whatsappProvider = {
      isConfigured: jest.fn().mockReturnValue(false),
      sendTemplateMessage: jest.fn(),
    };
    inAppService = {
      recordOrderEventNotification: jest.fn().mockResolvedValue(undefined),
    };

    dispatcher = new NotificationDispatcherService(
      logModel as never,
      emailService as unknown as EmailService,
      smsProvider,
      whatsappProvider,
      undefined,
      inAppService as unknown as InAppNotificationsService,
      fcmProvider,
      pushTokensService,
    );
  });

  it("sends exactly one FCM notification for a paid PENDING_ACCEPTANCE order and blocks duplicates", async () => {
    const order = buildOrderView();

    const first = await dispatcher.dispatchOrderEvent({
      eventType: "PAYMENT_CONFIRMED",
      order,
    });
    const replay = await dispatcher.dispatchOrderEvent({
      eventType: "PAYMENT_CONFIRMED",
      order,
    });

    expect(first.push).toBe("SENT");
    expect(replay.push).toBe("DUPLICATE");
    expect(mockMessaging.sendEachForMulticast).toHaveBeenCalledTimes(1);
  });

  it("never sends FCM push notifications for unpaid or non-PENDING_ACCEPTANCE orders", async () => {
    const unpaid = buildOrderView({
      _id: "order-unpaid",
      status: OrderLifecycleStatus.PENDING_PAYMENT,
      paymentStatus: OrderPaymentStatus.PENDING,
    });

    const summary = await dispatcher.dispatchOrderEvent({
      eventType: "PAYMENT_CONFIRMED",
      order: unpaid,
    });

    expect(summary.push).toBeUndefined();
    expect(mockMessaging.sendEachForMulticast).not.toHaveBeenCalled();
  });

  it("skips FCM gracefully when unconfigured without breaking email or in-app notifications", async () => {
    fcmProvider.setMessagingClientForTests(null);
    const order = buildOrderView({ _id: "order-no-fcm" });

    const summary = await dispatcher.dispatchOrderEvent({
      eventType: "PAYMENT_CONFIRMED",
      order,
    });

    expect(summary.push).toBe("SKIPPED_UNCONFIGURED");
    expect(summary.email).toBe("SENT");
    expect(inAppService.recordOrderEventNotification).toHaveBeenCalledTimes(1);
  });

  it("deactivates invalid/unregistered FCM tokens automatically", async () => {
    mockMessaging.sendEachForMulticast.mockResolvedValue({
      successCount: 0,
      failureCount: 1,
      responses: [
        {
          success: false,
          error: { code: "messaging/registration-token-not-registered", message: "Not registered" },
        },
      ],
    });

    const order = buildOrderView({ _id: "order-bad-token" });
    const summary = await dispatcher.dispatchOrderEvent({
      eventType: "PAYMENT_CONFIRMED",
      order,
    });

    expect(summary.push).toBe("FAILED");
    const activeTokens = await pushTokensService.listActiveOwnerTokens("owner-1");
    expect(activeTokens).toEqual([]);
  });

  it("enforces max 3 reminders, stops after acceptance, and retries on FCM failure", async () => {
    const t0 = new Date("2026-12-22T10:00:00.000Z");
    const store = createOrderLeaseStore([
      {
        _id: "ord-rem-1",
        orderNumber: "HOM-REM1",
        status: OrderLifecycleStatus.PENDING_ACCEPTANCE,
        paymentStatus: OrderPaymentStatus.PAID,
        isArchived: false,
        total: 350,
        customer: { name: "Rohan" },
        createdAt: new Date(t0.getTime() - 180_000),
        ownerAlertReminderCount: 0,
        ownerAlertClaimStatus: "IDLE",
      },
    ]);

    const reminderService = new OrderReminderService(
      store as never,
      logModel as never,
      fcmProvider,
      pushTokensService,
    );

    // Simulate transient FCM failure on first attempt: claim releases without incrementing count
    mockMessaging.sendEachForMulticast.mockRejectedValueOnce(new Error("FCM temporary outage"));
    const failedRun = await reminderService.processDueReminders(t0);
    expect(failedRun).toEqual({ claimed: 1, sent: 0, failed: 1 });
    expect(store.docs[0]!.ownerAlertReminderCount).toBe(0);
    expect(store.docs[0]!.ownerAlertClaimStatus).toBe("IDLE");

    // Retry succeeds -> reminder #1
    const r1 = await reminderService.processDueReminders(new Date(t0.getTime() + 60_000));
    expect(r1).toEqual({ claimed: 1, sent: 1, failed: 0 });
    expect(store.docs[0]!.ownerAlertReminderCount).toBe(1);

    // Reminder #2 & #3
    const r2 = await reminderService.processDueReminders(new Date(t0.getTime() + 250_000));
    expect(r2.sent).toBe(1);
    const r3 = await reminderService.processDueReminders(new Date(t0.getTime() + 450_000));
    expect(r3.sent).toBe(1);
    expect(store.docs[0]!.ownerAlertReminderCount).toBe(3);

    // Max 3 reached -> no 4th reminder
    const r4 = await reminderService.processDueReminders(new Date(t0.getTime() + 700_000));
    expect(r4).toEqual({ claimed: 0, sent: 0, failed: 0 });

    // Accepted order stops reminders immediately
    store.docs[0]!.ownerAlertReminderCount = 1;
    store.docs[0]!.status = OrderLifecycleStatus.CONFIRMED;
    const afterAccept = await reminderService.processDueReminders(new Date(t0.getTime() + 900_000));
    expect(afterAccept).toEqual({ claimed: 0, sent: 0, failed: 0 });
  });

  it("prevents concurrent workers from claiming the same order and recovers expired claims", async () => {
    const t0 = new Date("2026-12-22T10:00:00.000Z");
    const store = createOrderLeaseStore([
      {
        _id: "ord-conc-1",
        orderNumber: "HOM-CONC1",
        status: OrderLifecycleStatus.PENDING_ACCEPTANCE,
        paymentStatus: OrderPaymentStatus.PAID,
        isArchived: false,
        total: 400,
        customer: { name: "Kiran" },
        createdAt: new Date(t0.getTime() - 200_000),
        ownerAlertReminderCount: 0,
        ownerAlertClaimStatus: "CLAIMED",
        ownerAlertClaimToken: "crashed-worker-token",
        ownerAlertClaimExpiresAt: new Date(t0.getTime() + 30_000), // active lease
      },
    ]);

    const workerA = new OrderReminderService(
      store as never,
      logModel as never,
      fcmProvider,
      pushTokensService,
    );
    const workerB = new OrderReminderService(
      store as never,
      logModel as never,
      fcmProvider,
      pushTokensService,
    );

    // While lease is active, neither worker can claim it
    const activeLeaseRes = await workerA.processDueReminders(t0);
    expect(activeLeaseRes).toEqual({ claimed: 0, sent: 0, failed: 0 });

    // After lease expires (simulated worker crash), concurrent workers compete; only one claims & sends
    const afterExpiry = new Date(t0.getTime() + 45_000);
    const [resA, resB] = await Promise.all([
      workerA.processDueReminders(afterExpiry),
      workerB.processDueReminders(afterExpiry),
    ]);

    expect(resA.sent + resB.sent).toBe(1);
    expect(store.docs[0]!.ownerAlertReminderCount).toBe(1);
  });
});
