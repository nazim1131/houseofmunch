import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export type DatabaseConnectionStatus =
  "not_configured" | "connecting" | "connected" | "failed" | "disconnected";

export interface DatabaseStatusReport {
  configured: boolean;
  status: DatabaseConnectionStatus;
}

@Injectable()
export class DatabaseHealthService {
  private status: DatabaseConnectionStatus;
  private readonly configured: boolean;

  constructor(configService: ConfigService) {
    const uri = configService.get<string>("database.uri") ?? "";
    this.configured = uri.trim().length > 0;
    this.status = this.configured ? "connecting" : "not_configured";
  }

  setStatus(status: DatabaseConnectionStatus): void {
    this.status = status;
  }

  getReport(): DatabaseStatusReport {
    return {
      configured: this.configured,
      status: this.status,
    };
  }

  isConnected(): boolean {
    return this.configured && this.status === "connected";
  }
}
