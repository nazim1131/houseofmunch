import { Module } from "@nestjs/common";
import { CartModule } from "../cart/cart.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { SettingsModule } from "../settings/settings.module";
import {
  AdminOrdersController,
  CustomerOrdersController,
  ManagerOrdersController,
} from "./orders.controller";
import { OrdersService } from "./orders.service";

@Module({
  imports: [CartModule, NotificationsModule, RealtimeModule, SettingsModule],
  controllers: [CustomerOrdersController, AdminOrdersController, ManagerOrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
