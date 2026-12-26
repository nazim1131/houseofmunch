import { Module } from "@nestjs/common";
import { OrdersGateway } from "./orders.gateway";
import { OrdersRealtimeService } from "./orders-realtime.service";

@Module({
  providers: [OrdersRealtimeService, OrdersGateway],
  exports: [OrdersRealtimeService],
})
export class RealtimeModule {}
