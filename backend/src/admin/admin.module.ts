import { Module } from "@nestjs/common";
import { OrdersModule } from "../orders/orders.module";
import { AdminCustomersController } from "./admin-customers.controller";
import { AdminCustomersService } from "./admin-customers.service";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";

@Module({
  imports: [OrdersModule],
  controllers: [AdminController, AdminCustomersController],
  providers: [AdminService, AdminCustomersService],
  exports: [AdminService, AdminCustomersService],
})
export class AdminModule {}
