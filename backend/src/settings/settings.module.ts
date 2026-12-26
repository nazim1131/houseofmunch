import { Module } from "@nestjs/common";
import { AdminSettingsController, PublicSettingsController } from "./settings.controller";
import { SettingsService } from "./settings.service";
import { StoreAvailabilityService } from "./store-availability.service";

@Module({
  controllers: [PublicSettingsController, AdminSettingsController],
  providers: [StoreAvailabilityService, SettingsService],
  exports: [StoreAvailabilityService, SettingsService],
})
export class SettingsModule {}
