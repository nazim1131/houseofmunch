import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import * as cookieParser from "cookie-parser";
import helmet from "helmet";
import { createCorsOptions } from "./common/config/cors.config";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";
import { LoggingInterceptor } from "./common/interceptors/logging.interceptor";
import { createCsrfOriginMiddleware } from "./common/middleware/csrf-origin.middleware";
import { NodeEnvironment } from "./config/env.validation";

export function configureApp(app: INestApplication): void {
  const configService = app.get(ConfigService);
  const nodeEnv = configService.get<NodeEnvironment>("nodeEnv") ?? NodeEnvironment.Development;
  const isProduction = nodeEnv === NodeEnvironment.Production;
  const allowedOrigins = configService.get<string[]>("cors.allowedOrigins") ?? [];
  const swaggerEnabled = configService.get<boolean>("swaggerEnabled") ?? false;
  const trustProxyHops = configService.get<number>("trustProxyHops") ?? 1;

  const httpInstance = app.getHttpAdapter().getInstance() as {
    set?: (k: string, v: unknown) => void;
    disable?: (k: string) => void;
  };
  httpInstance.disable?.("x-powered-by");
  httpInstance.set?.("trust proxy", trustProxyHops);

  app.use(
    helmet({
      hsts: isProduction ? { maxAge: 31536000, includeSubDomains: true, preload: false } : false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      frameguard: { action: "sameorigin" },
      noSniff: true,
    }),
  );
  app.use(cookieParser());
  app.use(createCsrfOriginMiddleware(allowedOrigins));
  app.enableCors(createCorsOptions(allowedOrigins));
  app.setGlobalPrefix("api/v1");

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter(isProduction));
  app.useGlobalInterceptors(new LoggingInterceptor());
  app.enableShutdownHooks();

  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("House Of Munch API")
      .setDescription("House Of Munch Cloud Kitchen Ordering & Operations API")
      .setVersion("1.0")
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("api/docs", app, document);
  }
}
