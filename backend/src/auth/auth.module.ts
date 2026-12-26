import { DynamicModule, Global, Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { getModelToken, MongooseModule } from "@nestjs/mongoose";
import { EmailModule } from "../email/email.module";
import { AuthController } from "./auth.controller";
import { JwtAuthGuard, PermissionsGuard, RolesGuard } from "./guards/auth.guards";
import { RbacDemoController } from "./rbac-demo.controller";
import { OtpChallenge, OtpChallengeSchema } from "./schemas/otp-challenge.schema";
import { RefreshSession, RefreshSessionSchema } from "./schemas/refresh-session.schema";
import { AccountDeletionService } from "./services/account-deletion.service";
import { AuthTokenService } from "./services/auth-token.service";
import { AuthService } from "./services/auth.service";
import { OtpService } from "./services/otp.service";
import { PasswordService } from "./services/password.service";
import { SessionService } from "./services/session.service";

@Global()
@Module({})
export class AuthModule {
  static forRoot(hasMongo = Boolean(process.env.MONGODB_URI?.trim())): DynamicModule {
    return {
      module: AuthModule,
      imports: [
        JwtModule.register({}),
        EmailModule,
        ...(hasMongo
          ? [
              MongooseModule.forFeature([
                { name: OtpChallenge.name, schema: OtpChallengeSchema },
                { name: RefreshSession.name, schema: RefreshSessionSchema },
              ]),
            ]
          : []),
      ],
      controllers:
        process.env.NODE_ENV === "production"
          ? [AuthController]
          : [AuthController, RbacDemoController],
      providers: [
        ...(hasMongo
          ? []
          : [
              { provide: getModelToken(OtpChallenge.name), useValue: null },
              { provide: getModelToken(RefreshSession.name), useValue: null },
            ]),
        PasswordService,
        AuthTokenService,
        OtpService,
        SessionService,
        AccountDeletionService,
        AuthService,
        JwtAuthGuard,
        RolesGuard,
        PermissionsGuard,
      ],
      exports: [
        PasswordService,
        AuthTokenService,
        SessionService,
        AccountDeletionService,
        AuthService,
        JwtAuthGuard,
        RolesGuard,
        PermissionsGuard,
      ],
    };
  }
}
