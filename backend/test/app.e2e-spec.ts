import { Body, Controller, Get, Global, INestApplication, Module, Post } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { IsString, MinLength } from "class-validator";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PRODUCTION_ALLOWED_ORIGINS } from "../src/config/configuration";
import { LogLevel, NodeEnvironment } from "../src/config/env.validation";
import { DatabaseHealthService } from "../src/database/database-health.service";
import { HealthModule } from "../src/health/health.module";

class SampleValidationDto {
  @IsString()
  @MinLength(2)
  name!: string;
}

@Controller("test-foundation")
class TestFoundationController {
  @Post("validate")
  validateBody(@Body() dto: SampleValidationDto) {
    return { received: dto.name };
  }

  @Get("boom")
  throwUnexpected() {
    throw new Error("Sensitive diagnostic failure mongodb+srv://u:p@cluster/db");
  }
}

describe("House Of Munch Backend Foundation (e2e)", () => {
  const originalEnv = { ...process.env };
  let app: INestApplication;

  afterEach(async () => {
    if (app) {
      await app.close();
    }
    process.env = { ...originalEnv };
  });

  async function bootApp(
    envOverrides: Record<string, string | undefined>,
  ): Promise<INestApplication> {
    process.env = { ...originalEnv, NODE_ENV: "test", MONGODB_URI: "", ...envOverrides };
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ignoreEnvFile: true, skipDatabase: true })],
      controllers: [TestFoundationController],
    }).compile();

    const instance = moduleRef.createNestApplication();
    configureApp(instance);
    await instance.init();
    return instance;
  }

  /**
   * Boots the production HTTP pipeline (CORS, Helmet, ValidationPipe, AllExceptionsFilter,
   * Swagger disabled policy) without opening live sockets to an external MongoDB cluster.
   */
  async function bootProductionHttpPipeline(): Promise<INestApplication> {
    @Global()
    @Module({
      providers: [DatabaseHealthService],
      exports: [DatabaseHealthService],
    })
    class MockDbHealthModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              nodeEnv: NodeEnvironment.Production,
              port: 3000,
              logLevel: LogLevel.Log,
              swaggerEnabled: false,
              cors: { allowedOrigins: [...PRODUCTION_ALLOWED_ORIGINS] },
              database: { uri: "", configured: false },
            }),
          ],
        }),
        MockDbHealthModule,
        HealthModule,
      ],
      controllers: [TestFoundationController],
    }).compile();

    const instance = moduleRef.createNestApplication();
    configureApp(instance);
    await instance.init();
    return instance;
  }

  it("boots without MongoDB credentials, serves /api/v1/health (200) and /api/v1/health/ready (503)", async () => {
    app = await bootApp({ FRONTEND_URL: "http://localhost:5173" });
    const server = app.getHttpServer();

    const healthRes = await request(server).get("/api/v1/health").expect(200);
    expect(healthRes.body).toEqual(
      expect.objectContaining({
        status: "ok",
        service: "house-of-munch-api",
        environment: "test",
        database: { configured: false, status: "not_configured" },
      }),
    );
    expect(healthRes.headers["x-content-type-options"]).toBe("nosniff");

    const readyRes = await request(server).get("/api/v1/health/ready").expect(503);
    expect(readyRes.body).toEqual(
      expect.objectContaining({
        status: "not_ready",
        database: { configured: false, status: "not_configured" },
      }),
    );
  });

  it("enforces explicit CORS allowlist in development and production", async () => {
    app = await bootApp({
      NODE_ENV: "development",
      FRONTEND_URL: "http://localhost:5173",
      CUSTOMER_APP_URL: "http://localhost:5173",
      ADMIN_APP_URL: "http://localhost:5173",
    });
    const devServer = app.getHttpServer();

    const allowedDev = await request(devServer)
      .get("/api/v1/health")
      .set("Origin", "http://localhost:5173")
      .expect(200);
    expect(allowedDev.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(allowedDev.headers["access-control-allow-credentials"]).toBe("true");

    const rejectedDev = await request(devServer)
      .get("/api/v1/health")
      .set("Origin", "https://evil.example.com")
      .expect(200);
    expect(rejectedDev.headers["access-control-allow-origin"]).toBeUndefined();

    await app.close();

    app = await bootProductionHttpPipeline();
    const prodServer = app.getHttpServer();

    for (const origin of [
      "https://houseofmunch.in",
      "https://order.houseofmunch.in",
      "https://admin.houseofmunch.in",
    ]) {
      const okRes = await request(prodServer)
        .get("/api/v1/health")
        .set("Origin", origin)
        .expect(200);
      expect(okRes.headers["access-control-allow-origin"]).toBe(origin);
    }

    const blockedProd = await request(prodServer).get("/api/v1/health").expect(200);
    expect(blockedProd.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("enforces strict DTO validation pipeline (whitelist & forbidNonWhitelisted)", async () => {
    app = await bootApp({});
    const server = app.getHttpServer();

    const okRes = await request(server)
      .post("/api/v1/test-foundation/validate")
      .send({ name: "House Of Munch" })
      .expect(201);
    expect(okRes.body).toEqual({ received: "House Of Munch" });

    const invalidRes = await request(server)
      .post("/api/v1/test-foundation/validate")
      .send({ name: "M", extraAdminFlag: true })
      .expect(400);
    expect(invalidRes.body.statusCode).toBe(400);
    expect(JSON.stringify(invalidRes.body.message)).toContain("extraAdminFlag");
  });

  it("masks 500 error details in production and serves Swagger only according to policy", async () => {
    app = await bootApp({});
    const devServer = app.getHttpServer();

    const swaggerSpec = await request(devServer).get("/api/docs-json").expect(200);
    expect(swaggerSpec.body.info.title).toBe("House Of Munch API");
    expect(swaggerSpec.body.info.version).toBe("1.0");
    expect(swaggerSpec.body.components.securitySchemes.bearer).toBeDefined();

    await app.close();

    app = await bootProductionHttpPipeline();
    const prodServer = app.getHttpServer();

    const boomRes = await request(prodServer).get("/api/v1/test-foundation/boom").expect(500);
    expect(boomRes.body.message).toBe("Internal server error");
    expect(JSON.stringify(boomRes.body)).not.toContain("Sensitive diagnostic failure");

    // Swagger disabled by default in production
    await request(prodServer).get("/api/docs-json").expect(404);
  });
});
