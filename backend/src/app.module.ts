import { DynamicModule, Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { resolve } from "node:path";
import { AddOnsModule } from "./addons/addons.module";
import { AdminModule } from "./admin/admin.module";
import { AuthModule } from "./auth/auth.module";
import { CartModule } from "./cart/cart.module";
import { CategoriesModule } from "./categories/categories.module";
import { CommerceSchemasModule } from "./commerce/commerce-schemas.module";
import { ContactModule } from "./contact/contact.module";
import { configuration } from "./config/configuration";
import { validateEnv } from "./config/env.validation";
import { DashboardModule } from "./dashboard/dashboard.module";
import { DatabaseModule } from "./database/database.module";
import { EmailModule } from "./email/email.module";
import { HealthModule } from "./health/health.module";
import { LegalPagesModule } from "./legal/legal-pages.module";
import { MediaModule } from "./media/media.module";
import { MenuSchemasModule } from "./menu/menu-schemas.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { OrdersModule } from "./orders/orders.module";
import { PaymentsModule } from "./payments/payments.module";
import { PricingModule } from "./pricing/pricing.module";
import { ProductsModule } from "./products/products.module";
import { RealtimeModule } from "./realtime/realtime.module";
import { SettingsModule } from "./settings/settings.module";
import { UsersModule } from "./users/users.module";

export interface AppModuleOptions {
  ignoreEnvFile?: boolean;
  skipDatabase?: boolean;
}

@Module({})
export class AppModule {
  static register(options: AppModuleOptions = {}): DynamicModule {
    const ignoreEnvFile = options.ignoreEnvFile ?? process.env.NODE_ENV === "test";
    const configModule = ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile,
      envFilePath: [resolve(__dirname, "..", ".env"), resolve(process.cwd(), ".env")],
      load: [configuration],
      validate: validateEnv,
    });

    const useMongo = options.skipDatabase ? false : Boolean(process.env.MONGODB_URI?.trim());

    return {
      module: AppModule,
      imports: [
        configModule,
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
        DatabaseModule.forRoot(useMongo),
        MenuSchemasModule.forRoot(useMongo),
        CommerceSchemasModule.forRoot(useMongo),
        PricingModule,
        UsersModule.forRoot(useMongo),
        EmailModule,
        AuthModule.forRoot(useMongo),
        AdminModule,
        CategoriesModule,
        MediaModule,
        ProductsModule,
        AddOnsModule,
        NotificationsModule,
        RealtimeModule,
        CartModule,
        OrdersModule,
        PaymentsModule,
        SettingsModule,
        LegalPagesModule,
        ContactModule,
        DashboardModule,
        HealthModule,
      ],
      providers: [
        {
          provide: APP_GUARD,
          useClass: ThrottlerGuard,
        },
      ],
    };
  }
}
