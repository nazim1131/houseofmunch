import { Module } from "@nestjs/common";
import { BrevoEmailProvider } from "./brevo-email.provider";
import { EMAIL_PROVIDER_TOKEN } from "./email-provider.interface";
import { EmailService } from "./email.service";

@Module({
  providers: [
    BrevoEmailProvider,
    {
      provide: EMAIL_PROVIDER_TOKEN,
      useExisting: BrevoEmailProvider,
    },
    EmailService,
  ],
  exports: [EmailService, EMAIL_PROVIDER_TOKEN],
})
export class EmailModule {}
