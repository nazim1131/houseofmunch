import { Module } from "@nestjs/common";
import { EmailModule } from "../email/email.module";
import { SettingsModule } from "../settings/settings.module";
import { ContactController } from "./contact.controller";
import { ContactService } from "./contact.service";

@Module({
  imports: [SettingsModule, EmailModule],
  controllers: [ContactController],
  providers: [ContactService],
  exports: [ContactService],
})
export class ContactModule {}
