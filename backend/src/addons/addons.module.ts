import { Module } from "@nestjs/common";
import { AdminAddOnsController, PublicAddOnsController } from "./addons.controller";
import { AddOnsService } from "./addons.service";

@Module({
  controllers: [PublicAddOnsController, AdminAddOnsController],
  providers: [AddOnsService],
  exports: [AddOnsService],
})
export class AddOnsModule {}
