import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { getModelToken } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { AppModule } from "../app.module";
import { migrateLegalPagesData } from "../legal/legal-seed-data";
import {
  LegalAuditLog,
  LegalAuditLogDocument,
  LegalPage,
  LegalPageDocument,
} from "../legal/schemas/legal-page.schema";

/**
 * Idempotent legal pages migration script.
 * Migrates the existing Privacy Policy, Terms & Conditions, and Cancellation & Refund Policy
 * into structured MongoDB documents as DRAFT (`published: null`).
 * Never overwrites pages that already exist or have been edited by an Admin.
 */
async function migrateLegalPagesCli(): Promise<void> {
  const logger = new Logger("LegalPagesMigration");
  const app = await NestFactory.createApplicationContext(AppModule.register(), {
    logger: ["error", "warn", "log"],
  });

  try {
    const legalPageModel = app.get<Model<LegalPageDocument> | null>(getModelToken(LegalPage.name));
    const auditLogModel = app.get<Model<LegalAuditLogDocument> | null>(
      getModelToken(LegalAuditLog.name),
    );

    if (!legalPageModel) {
      throw new Error("MONGODB_URI must be configured before running migrate:legal.");
    }

    const summary = await migrateLegalPagesData({
      legalPageModel,
      auditLogModel,
    });

    logger.log(
      `Idempotent legal pages migration complete: inserted=[${summary.insertedSlugs.join(", ")}], skipped=[${summary.skippedSlugs.join(", ")}]. All newly migrated pages remain DRAFT until reviewed and published by an Admin.`,
    );
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  void migrateLegalPagesCli().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Legal pages migration failed: ${message}`);
    process.exit(1);
  });
}
