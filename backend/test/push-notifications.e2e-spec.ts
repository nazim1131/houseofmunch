import { INestApplication } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { OtpChallenge } from "../src/auth/schemas/otp-challenge.schema";
import { RefreshSession } from "../src/auth/schemas/refresh-session.schema";
import { PasswordService } from "../src/auth/services/password.service";
import { DEFAULT_ROLE_PERMISSIONS } from "../src/common/enums/permission.enum";
import { Role } from "../src/common/enums/role.enum";
import { EMAIL_PROVIDER_TOKEN, EmailProvider } from "../src/email/email-provider.interface";
import { FcmProviderService } from "../src/notifications/fcm-provider.service";
import { DevicePushToken } from "../src/notifications/schemas/device-push-token.schema";
import { User } from "../src/users/schemas/user.schema";
import { UsersService } from "../src/users/users.service";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("Owner Push Token & FCM Test Alert Endpoints (e2e)", () => {
  const originalEnv = { ...process.env };
  let app: INestApplication;
  let userModel: InMemoryModel;
  let otpModel: InMemoryModel;
  let sessionModel: InMemoryModel;
  let pushTokenModel: InMemoryModel;
  let fcmProvider: FcmProviderService;
  let ownerAccessToken: string;
  let otherAdminAccessToken: string;
  let managerAccessToken: string;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      MONGODB_URI: "",
      FRONTEND_URL: "http://localhost:5173",
      CUSTOMER_APP_URL: "http://localhost:5173",
      ADMIN_APP_URL: "http://localhost:5173",
      JWT_ACCESS_SECRET: "a".repeat(64),
      JWT_REFRESH_SECRET: "b".repeat(64),
      JWT_ACCESS_TTL: "15m",
      JWT_REFRESH_TTL: "7d",
      COOKIE_SECURE: "false",
      COOKIE_SAME_SITE: "lax",
    };

    userModel = new InMemoryModel(["email", "phone"]);
    otpModel = new InMemoryModel();
    sessionModel = new InMemoryModel(["sessionId"]);
    pushTokenModel = new InMemoryModel(["token"]);

    const mockEmailProvider: EmailProvider = {
      isConfigured: () => false,
      sendTransactionalEmail: async () => undefined,
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ignoreEnvFile: true, skipDatabase: true })],
    })
      .overrideProvider(getModelToken(User.name))
      .useValue(userModel)
      .overrideProvider(getModelToken(OtpChallenge.name))
      .useValue(otpModel)
      .overrideProvider(getModelToken(RefreshSession.name))
      .useValue(sessionModel)
      .overrideProvider(getModelToken(DevicePushToken.name))
      .useValue(pushTokenModel)
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    fcmProvider = moduleRef.get(FcmProviderService);
    fcmProvider.setMessagingClientForTests({
      sendEachForMulticast: jest.fn().mockResolvedValue({
        successCount: 1,
        failureCount: 0,
        responses: [{ success: true }],
      }),
    });

    const passwordService = moduleRef.get(PasswordService);
    const usersService = moduleRef.get(UsersService);
    const passHash = await passwordService.hash("OwnerPass#123");

    const ownerDoc = await usersService.createStaffAccount({
      name: "Owner Admin",
      email: "owner@houseofmunch.in",
      passwordHash: passHash,
      role: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
    });

    await usersService.createStaffAccount({
      name: "Other Admin",
      email: "other-admin@houseofmunch.in",
      passwordHash: passHash,
      role: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
    });

    await usersService.createStaffAccount({
      name: "Kitchen Manager",
      email: "manager@houseofmunch.in",
      passwordHash: passHash,
      role: Role.MANAGER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.MANAGER]],
    });

    process.env.MOBILE_OWNER_ADMIN_ID = String(ownerDoc._id);

    const ownerLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "owner@houseofmunch.in", password: "OwnerPass#123" })
      .expect(200);
    ownerAccessToken = ownerLogin.body.accessToken as string;

    const otherAdminLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/admin/login")
      .send({ email: "other-admin@houseofmunch.in", password: "OwnerPass#123" })
      .expect(200);
    otherAdminAccessToken = extractCookie(otherAdminLogin.headers["set-cookie"], "hom_access")!;

    const managerLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "OwnerPass#123" })
      .expect(200);
    managerAccessToken = extractCookie(managerLogin.headers["set-cookie"], "hom_access")!;
  });

  afterEach(async () => {
    await app.close();
    process.env = { ...originalEnv };
  });

  it("registers, tests, and deactivates Owner FCM token while blocking non-Owner roles", async () => {
    const sampleToken = "fcm_android_token_sample_abcdefghijklmnopqrstuvwxyz_12345";

    await request(app.getHttpServer())
      .post("/api/v1/notifications/push-token")
      .send({ token: sampleToken })
      .expect(401);

    await request(app.getHttpServer())
      .post("/api/v1/notifications/push-token")
      .set("Authorization", `Bearer ${managerAccessToken}`)
      .send({ token: sampleToken })
      .expect(403);

    await request(app.getHttpServer())
      .post("/api/v1/notifications/push-token")
      .set("Authorization", `Bearer ${otherAdminAccessToken}`)
      .send({ token: sampleToken })
      .expect(403);

    const regRes = await request(app.getHttpServer())
      .post("/api/v1/notifications/push-token")
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .send({
        token: sampleToken,
        platform: "android",
        deviceName: "Owner Pixel",
        appVersion: "1.0.0",
      })
      .expect(200);
    expect(regRes.body.active).toBe(true);
    expect(regRes.body.platform).toBe("android");

    const testRes = await request(app.getHttpServer())
      .post("/api/v1/notifications/push-token/test")
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .send({})
      .expect(200);
    expect(testRes.body).toEqual({
      sentCount: 1,
      failureCount: 0,
      invalidTokensDeactivated: 0,
    });

    const delRes = await request(app.getHttpServer())
      .delete("/api/v1/notifications/push-token")
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .send({ token: sampleToken })
      .expect(200);
    expect(delRes.body).toEqual({ deactivated: true });
  });
});
