import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DatabaseHealthService, DatabaseStatusReport } from "../database/database-health.service";

export interface HealthResponse {
  status: "ok";
  service: string;
  environment: string;
  timestamp: string;
  database: DatabaseStatusReport;
}

export interface ReadinessResponse {
  status: "ready" | "not_ready";
  service: string;
  environment: string;
  timestamp: string;
  database: DatabaseStatusReport;
}

@Injectable()
export class HealthService {
  constructor(
    private readonly configService: ConfigService,
    private readonly dbHealth: DatabaseHealthService,
  ) {}

  getLiveness(): HealthResponse {
    return {
      status: "ok",
      service: "house-of-munch-api",
      environment: this.configService.get<string>("nodeEnv") ?? "development",
      timestamp: new Date().toISOString(),
      database: this.dbHealth.getReport(),
    };
  }

  getReadiness(): { ready: boolean; body: ReadinessResponse } {
    const db = this.dbHealth.getReport();
    const ready = this.dbHealth.isConnected();

    return {
      ready,
      body: {
        status: ready ? "ready" : "not_ready",
        service: "house-of-munch-api",
        environment: this.configService.get<string>("nodeEnv") ?? "development",
        timestamp: new Date().toISOString(),
        database: db,
      },
    };
  }
}
