import { DynamicModule, Global, Module } from "@nestjs/common";
import { getModelToken, MongooseModule } from "@nestjs/mongoose";
import { Cart, CartSchema } from "../cart/schemas/cart.schema";
import { ContactInquiry, ContactInquirySchema } from "../contact/schemas/contact-inquiry.schema";
import {
  DevicePushToken,
  DevicePushTokenSchema,
} from "../notifications/schemas/device-push-token.schema";
import {
  InAppNotification,
  InAppNotificationSchema,
} from "../notifications/schemas/in-app-notification.schema";
import {
  NotificationLog,
  NotificationLogSchema,
} from "../notifications/schemas/notification-log.schema";
import { Order, OrderSchema } from "../orders/schemas/order.schema";
import { OrderAuditLog, OrderAuditLogSchema } from "../orders/schemas/order-audit-log.schema";
import {
  AccountDeletionRequest,
  AccountDeletionRequestSchema,
  CustomerAuditLog,
  CustomerAuditLogSchema,
} from "../users/schemas/account-deletion.schema";
import {
  PaymentWebhookEvent,
  PaymentWebhookEventSchema,
} from "../payments/schemas/payment-webhook-event.schema";
import {
  LegalAuditLog,
  LegalAuditLogSchema,
  LegalBusinessDetails,
  LegalBusinessDetailsSchema,
  LegalPage,
  LegalPageSchema,
} from "../legal/schemas/legal-page.schema";
import { StoreSettings, StoreSettingsSchema } from "../settings/schemas/store-settings.schema";

@Global()
@Module({})
export class CommerceSchemasModule {
  static forRoot(hasMongo = Boolean(process.env.MONGODB_URI?.trim())): DynamicModule {
    return {
      module: CommerceSchemasModule,
      imports: hasMongo
        ? [
            MongooseModule.forFeature([
              { name: Cart.name, schema: CartSchema },
              { name: Order.name, schema: OrderSchema },
              { name: OrderAuditLog.name, schema: OrderAuditLogSchema },
              {
                name: PaymentWebhookEvent.name,
                schema: PaymentWebhookEventSchema,
              },
              {
                name: StoreSettings.name,
                schema: StoreSettingsSchema,
              },
              {
                name: NotificationLog.name,
                schema: NotificationLogSchema,
              },
              {
                name: InAppNotification.name,
                schema: InAppNotificationSchema,
              },
              {
                name: DevicePushToken.name,
                schema: DevicePushTokenSchema,
              },
              {
                name: LegalPage.name,
                schema: LegalPageSchema,
              },
              {
                name: LegalBusinessDetails.name,
                schema: LegalBusinessDetailsSchema,
              },
              {
                name: LegalAuditLog.name,
                schema: LegalAuditLogSchema,
              },
              {
                name: ContactInquiry.name,
                schema: ContactInquirySchema,
              },
              {
                name: AccountDeletionRequest.name,
                schema: AccountDeletionRequestSchema,
              },
              {
                name: CustomerAuditLog.name,
                schema: CustomerAuditLogSchema,
              },
            ]),
          ]
        : [],
      providers: hasMongo
        ? []
        : [
            { provide: getModelToken(Cart.name), useValue: null },
            { provide: getModelToken(Order.name), useValue: null },
            { provide: getModelToken(OrderAuditLog.name), useValue: null },
            { provide: getModelToken(PaymentWebhookEvent.name), useValue: null },
            { provide: getModelToken(StoreSettings.name), useValue: null },
            { provide: getModelToken(NotificationLog.name), useValue: null },
            { provide: getModelToken(InAppNotification.name), useValue: null },
            { provide: getModelToken(DevicePushToken.name), useValue: null },
            { provide: getModelToken(LegalPage.name), useValue: null },
            { provide: getModelToken(LegalBusinessDetails.name), useValue: null },
            { provide: getModelToken(LegalAuditLog.name), useValue: null },
            { provide: getModelToken(ContactInquiry.name), useValue: null },
            { provide: getModelToken(AccountDeletionRequest.name), useValue: null },
            { provide: getModelToken(CustomerAuditLog.name), useValue: null },
          ],
      exports: hasMongo
        ? [MongooseModule]
        : [
            getModelToken(Cart.name),
            getModelToken(Order.name),
            getModelToken(OrderAuditLog.name),
            getModelToken(PaymentWebhookEvent.name),
            getModelToken(StoreSettings.name),
            getModelToken(NotificationLog.name),
            getModelToken(InAppNotification.name),
            getModelToken(DevicePushToken.name),
            getModelToken(LegalPage.name),
            getModelToken(LegalBusinessDetails.name),
            getModelToken(LegalAuditLog.name),
            getModelToken(ContactInquiry.name),
            getModelToken(AccountDeletionRequest.name),
            getModelToken(CustomerAuditLog.name),
          ],
    };
  }
}
