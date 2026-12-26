import { Module } from "@nestjs/common";
import { CartModule } from "../cart/cart.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { OrdersModule } from "../orders/orders.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { SettingsModule } from "../settings/settings.module";
import {
  AdminPaymentsController,
  CustomerPaymentsController,
  RazorpayWebhookController,
} from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { RazorpayApiProvider } from "./razorpay-api.provider";
import { RAZORPAY_PROVIDER_TOKEN } from "./razorpay-provider.interface";

@Module({
  imports: [OrdersModule, CartModule, NotificationsModule, RealtimeModule, SettingsModule],
  controllers: [CustomerPaymentsController, RazorpayWebhookController, AdminPaymentsController],
  providers: [
    PaymentsService,
    RazorpayApiProvider,
    {
      provide: RAZORPAY_PROVIDER_TOKEN,
      useExisting: RazorpayApiProvider,
    },
  ],
  exports: [PaymentsService, RAZORPAY_PROVIDER_TOKEN],
})
export class PaymentsModule {}
