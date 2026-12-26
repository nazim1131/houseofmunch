import { Logger, LogLevel as NestLogLevel } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import * as dns from "node:dns";
import { AppModule } from "./app.module";
import { configureApp } from "./app.setup";
import { LogLevel } from "./config/env.validation";

function mapNestLoggerLevels(level: LogLevel): NestLogLevel[] {
  const order: NestLogLevel[] = ["fatal", "error", "warn", "log", "debug", "verbose"];
  const idx = order.indexOf(level);
  return idx >= 0 ? order.slice(0, idx + 1) : ["fatal", "error", "warn", "log"];
}

async function bootstrap(): Promise<void> {
  const initialLogLevel = (process.env.LOG_LEVEL as LogLevel) || LogLevel.Debug;
  const app = await NestFactory.create(AppModule.register(), {
    rawBody: true,
    logger: mapNestLoggerLevels(initialLogLevel),
  });

  configureApp(app);

  const configService = app.get(ConfigService);
  const port = configService.get<number>("port") ?? 3000;
  const nodeEnv = configService.get<string>("nodeEnv") ?? "development";

  const httpServer = (await app.listen(port, "0.0.0.0")) as {
    requestTimeout?: number;
    keepAliveTimeout?: number;
    headersTimeout?: number;
  };
  httpServer.requestTimeout = 30_000;
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  const dnsOrderInfo = nodeEnv !== "production" ? `, dnsOrder=${dns.getDefaultResultOrder()}` : "";
  Logger.log(
    `House Of Munch API listening on port ${port} (${nodeEnv}${dnsOrderInfo})`,
    "Bootstrap",
  );
}

void bootstrap();
