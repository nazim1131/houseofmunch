import { Module } from "@nestjs/common";
import { AdminLegalPagesController, PublicLegalPagesController } from "./legal-pages.controller";
import { LegalPagesService } from "./legal-pages.service";

@Module({
  controllers: [PublicLegalPagesController, AdminLegalPagesController],
  providers: [LegalPagesService],
  exports: [LegalPagesService],
})
export class LegalPagesModule {}
