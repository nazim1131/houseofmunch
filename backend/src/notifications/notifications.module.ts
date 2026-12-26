import { Module } from "@nestjs/common";
import { EmailModule } from "../email/email.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { SmsModule } from "../sms/sms.module";
import { FcmProviderService } from "./fcm-provider.service";
import { InAppNotificationsService } from "./in-app-notifications.service";
import { NotificationDispatcherService } from "./notification-dispatcher.service";
import { NotificationsController } from "./notifications.controller";
import { OrderReminderService } from "./order-reminder.service";
import { PushTokensController } from "./push-tokens.controller";
import { PushTokensService } from "./push-tokens.service";
import { WHATSAPP_PROVIDER_TOKEN } from "./whatsapp-provider.interface";
import { WhatsappService } from "./whatsapp.service";

@Module({
  imports: [EmailModule, SmsModule, RealtimeModule],
  controllers: [NotificationsController, PushTokensController],
  providers: [
    WhatsappService,
    {
      provide: WHATSAPP_PROVIDER_TOKEN,
      useExisting: WhatsappService,
    },
    FcmProviderService,
    PushTokensService,
    OrderReminderService,
    InAppNotificationsService,
    NotificationDispatcherService,
  ],
  exports: [
    NotificationDispatcherService,
    InAppNotificationsService,
    FcmProviderService,
    PushTokensService,
    OrderReminderService,
    WHATSAPP_PROVIDER_TOKEN,
    WhatsappService,
  ],
})
export class NotificationsModule {}
