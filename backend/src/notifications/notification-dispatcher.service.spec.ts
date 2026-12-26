import { ServiceUnavailableException } from "@nestjs/common";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import type { EmailService } from "../email/email.service";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import type { OrderView } from "../orders/orders.service";
import type { SmsProvider } from "../sms/sms-provider.interface";
import type { UsersService } from "../users/users.service";
import type { InAppNotificationsService } from "./in-app-notifications.service";
import { NotificationDispatcherService } from "./notification-dispatcher.service";
import type { WhatsappProvider } from "./whatsapp-provider.interface";

function sampleOrder(): OrderView {
  return {
    _id: "order-obj-1",
    id: "HOM-7001",
    orderNumber: "HOM-7001",
    customerId: "cust-1",
    customer: {
      name: "Nazim",
      email: "nazim@example.com",
      phone: "+919800000001",
    },
    delivery: {
      address: "Sector 12",
      landmark: "Gate 1",
      contact: "+919800000001",
    },
    manualDispatch: { booked: false },
    items: [
      {
        productId: "p1",
        productSlug: "garlic-naan",
        name: "Garlic Naan",
        veg: true,
        quantity: 2,
        unitBasePricePaise: 10000,
        unitAddOnsPricePaise: 0,
        unitPricePaise: 10000,
        lineTotalPaise: 20000,
        unitPrice: 100,
        lineTotal: 200,
        note: "",
        addOns: [],
      },
    ],
    currency: "INR",
    itemsSubtotalPaise: 20000,
    addOnsSubtotalPaise: 0,
    subtotalPaise: 20000,
    deliveryFeePaise: 0,
    taxTotalPaise: 1000,
    totalPaise: 21000,
    itemsSubtotal: 200,
    addOnsSubtotal: 0,
    subtotal: 200,
    deliveryFee: 0,
    taxTotal: 10,
    total: 210,
    taxLines: [],
    orderNotes: "",
    prepMinutes: 15,
    prepExtensionMinutes: 0,
    status: OrderLifecycleStatus.CONFIRMED,
    displayStatus: "Accepted",
    paymentStatus: OrderPaymentStatus.PAID,
    canCancel: true,
  };
}

describe("NotificationDispatcherService", () => {
  let logModel: InMemoryModel;
  let emailService: jest.Mocked<Pick<EmailService, "isConfigured" | "sendOrderLifecycleEmail">>;
  let smsProvider: jest.Mocked<SmsProvider>;
  let whatsappProvider: jest.Mocked<WhatsappProvider>;
  let usersService: jest.Mocked<Pick<UsersService, "findById">>;
  let inAppNotificationsService: jest.Mocked<
    Pick<InAppNotificationsService, "recordOrderEventNotification">
  >;
  let service: NotificationDispatcherService;

  beforeEach(() => {
    logModel = new InMemoryModel(["idempotencyKey"]);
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
    usersService = {
      findById: jest.fn().mockResolvedValue({
        notificationPreferences: {
          smsOptIn: false,
          whatsappOptIn: false,
        },
      } as never),
    };
    inAppNotificationsService = {
      recordOrderEventNotification: jest.fn().mockResolvedValue(undefined),
    };

    service = new NotificationDispatcherService(
      logModel as never,
      emailService as unknown as EmailService,
      smsProvider,
      whatsappProvider,
      usersService as unknown as UsersService,
      inAppNotificationsService as unknown as InAppNotificationsService,
    );
  });

  it("prevents duplicate notifications on repeated triggers for the same order event", async () => {
    const order = sampleOrder();

    const first = await service.dispatchOrderEvent({
      eventType: "PAYMENT_CONFIRMED",
      order,
    });
    expect(first).toEqual({
      email: "SENT",
      sms: "SKIPPED_OPT_OUT",
      whatsapp: "SKIPPED_OPT_OUT",
    });
    expect(emailService.sendOrderLifecycleEmail).toHaveBeenCalledTimes(1);
    expect(inAppNotificationsService.recordOrderEventNotification).toHaveBeenCalledTimes(1);

    // Duplicate call (e.g. Razorpay webhook retry or parallel verify + webhook)
    const second = await service.dispatchOrderEvent({
      eventType: "PAYMENT_CONFIRMED",
      order,
    });
    expect(second).toEqual({
      email: "DUPLICATE",
      sms: "DUPLICATE",
      whatsapp: "DUPLICATE",
    });
    expect(emailService.sendOrderLifecycleEmail).toHaveBeenCalledTimes(1);
  });

  it("skips SMS and WhatsApp when providers are configured but customer has not opted in", async () => {
    const order = sampleOrder();
    smsProvider.isConfigured.mockReturnValue(true);
    whatsappProvider.isConfigured.mockReturnValue(true);
    usersService.findById.mockResolvedValue({
      notificationPreferences: {
        smsOptIn: false,
        whatsappOptIn: false,
      },
    } as never);

    const result = await service.dispatchOrderEvent({
      eventType: "ORDER_READY",
      order,
    });

    expect(result).toEqual({
      email: "SENT",
      sms: "SKIPPED_OPT_OUT",
      whatsapp: "SKIPPED_OPT_OUT",
    });
    expect(smsProvider.sendTransactionalSms).not.toHaveBeenCalled();
    expect(whatsappProvider.sendTemplateMessage).not.toHaveBeenCalled();
  });

  it("retries transient email failures up to bounded attempts and isolates SMS/WhatsApp provider errors when opted in", async () => {
    const order = sampleOrder();
    usersService.findById.mockResolvedValue({
      notificationPreferences: {
        smsOptIn: true,
        whatsappOptIn: true,
      },
    } as never);

    // Fail once transiently, succeed on attempt 2
    emailService.sendOrderLifecycleEmail
      .mockRejectedValueOnce(new Error("Temporary network hiccup"))
      .mockResolvedValueOnce(undefined);

    // Configure SMS + WhatsApp to simulate provider outage safely
    smsProvider.isConfigured.mockReturnValue(true);
    smsProvider.sendTransactionalSms.mockRejectedValue(
      new ServiceUnavailableException("SMS gateway offline"),
    );
    whatsappProvider.isConfigured.mockReturnValue(true);
    whatsappProvider.sendTemplateMessage.mockRejectedValue(
      new ServiceUnavailableException("WhatsApp gateway offline"),
    );

    const result = await service.dispatchOrderEvent({
      eventType: "ORDER_PREPARING",
      order,
    });

    expect(result).toEqual({
      email: "SENT",
      sms: "FAILED",
      whatsapp: "FAILED",
    });
    expect(emailService.sendOrderLifecycleEmail).toHaveBeenCalledTimes(2);
    expect(smsProvider.sendTransactionalSms).toHaveBeenCalledTimes(3);
    expect(whatsappProvider.sendTemplateMessage).toHaveBeenCalledTimes(3);

    const smsLog = await logModel
      .findOne({ idempotencyKey: `SMS:ORDER_PREPARING:${order._id}` })
      .exec();
    expect(smsLog && !Array.isArray(smsLog) ? smsLog.status : null).toBe("FAILED");
    expect(smsLog && !Array.isArray(smsLog) ? smsLog.attempts : null).toBe(3);
  });
});
