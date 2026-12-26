import { ConfigService } from "@nestjs/config";
import { DatabaseHealthService } from "../database/database-health.service";
import { HealthService } from "./health.service";

describe("HealthService & DatabaseHealthService", () => {
  function createServices(mongoUri: string, nodeEnv = "test") {
    const config = new ConfigService({
      nodeEnv,
      database: { uri: mongoUri, configured: mongoUri.length > 0 },
    });
    const dbHealth = new DatabaseHealthService(config);
    const health = new HealthService(config, dbHealth);
    return { dbHealth, health };
  }

  it("reports database not_configured and readiness false when MONGODB_URI is missing", () => {
    const { health } = createServices("");
    const liveness = health.getLiveness();
    const readiness = health.getReadiness();

    expect(liveness.status).toBe("ok");
    expect(liveness.database).toEqual({ configured: false, status: "not_configured" });
    expect(readiness.ready).toBe(false);
    expect(readiness.body.status).toBe("not_ready");
  });

  it("transitions readiness based on actual connection status", () => {
    const { dbHealth, health } = createServices("mongodb+srv://demo:demo@example.invalid/db");

    expect(health.getReadiness().ready).toBe(false);
    expect(health.getReadiness().body.database.status).toBe("connecting");

    dbHealth.setStatus("connected");
    expect(health.getReadiness().ready).toBe(true);
    expect(health.getReadiness().body.status).toBe("ready");

    dbHealth.setStatus("failed");
    expect(health.getReadiness().ready).toBe(false);
    expect(health.getReadiness().body.database.status).toBe("failed");
  });
});
