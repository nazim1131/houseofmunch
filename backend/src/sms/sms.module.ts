import { Module } from "@nestjs/common";
import { SMS_PROVIDER_TOKEN } from "./sms-provider.interface";
import { SmsService } from "./sms.service";

@Module({
  providers: [
    SmsService,
    {
      provide: SMS_PROVIDER_TOKEN,
      useExisting: SmsService,
    },
  ],
  exports: [SmsService, SMS_PROVIDER_TOKEN],
})
export class SmsModule {}
