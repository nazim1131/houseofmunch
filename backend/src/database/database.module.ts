import {
  DynamicModule,
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationShutdown,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { getConnectionToken, MongooseModule } from "@nestjs/mongoose";
import { Connection } from "mongoose";
import { DatabaseHealthService } from "./database-health.service";

function sanitizeConnectionError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/mongodb(\+srv)?:\/\/[^\s"']+/gi, "[REDACTED_MONGODB_URI]");
}

@Global()
@Module({
  providers: [DatabaseHealthService],
  exports: [DatabaseHealthService],
})
class DatabaseStateModule {}

@Module({})
export class DatabaseModule implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(
    private readonly dbHealth: DatabaseHealthService,
    @Optional() @Inject(getConnectionToken()) private readonly connection?: Connection,
  ) {}

  static forRoot(useMongo = Boolean(process.env.MONGODB_URI?.trim())): DynamicModule {
    if (!useMongo) {
      return {
        module: DatabaseModule,
        imports: [DatabaseStateModule],
        exports: [DatabaseStateModule],
      };
    }

    return {
      module: DatabaseModule,
      imports: [
        DatabaseStateModule,
        MongooseModule.forRootAsync({
          inject: [ConfigService, DatabaseHealthService],
          useFactory: (configService: ConfigService, dbHealth: DatabaseHealthService) => {
            const logger = new Logger("Mongoose");
            return {
              uri: configService.get<string>("database.uri"),
              serverSelectionTimeoutMS: 5000,
              connectTimeoutMS: 5000,
              connectionFactory: (connection: Connection) => {
                connection.on("connecting", () => {
                  dbHealth.setStatus("connecting");
                  logger.log("Connecting to MongoDB...");
                });
                connection.on("connected", () => {
                  dbHealth.setStatus("connected");
                  logger.log("MongoDB connection established.");
                });
                connection.on("disconnected", () => {
                  if (dbHealth.getReport().status !== "failed") {
                    dbHealth.setStatus("disconnected");
                  }
                  logger.warn("MongoDB disconnected.");
                });
                connection.on("error", (err: unknown) => {
                  dbHealth.setStatus("failed");
                  logger.error(`MongoDB connection error: ${sanitizeConnectionError(err)}`);
                });

                if (connection.readyState === 1) {
                  dbHealth.setStatus("connected");
                }
                return connection;
              },
            };
          },
        }),
      ],
      exports: [DatabaseStateModule, MongooseModule],
    };
  }

  async onApplicationShutdown(signal?: string): Promise<void> {
    if (this.connection && this.connection.readyState !== 0) {
      this.logger.log(`Closing MongoDB connection cleanly on shutdown (${signal ?? "exit"}).`);
      await this.connection.close();
      this.dbHealth.setStatus("disconnected");
    }
  }
}
