import { Module } from "@nestjs/common";
import { OrdersModule } from "../orders/orders.module";
import { ProductsModule } from "../products/products.module";
import { SettingsModule } from "../settings/settings.module";
import { AdminDashboardController, ManagerDashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";

@Module({
  imports: [OrdersModule, ProductsModule, SettingsModule],
  controllers: [AdminDashboardController, ManagerDashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
