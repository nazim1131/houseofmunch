import { CorsOptions } from "@nestjs/common/interfaces/external/cors-options.interface";

/**
 * Builds strict origin-validated CORS options compatible with cookie credentials.
 * Never permits wildcard `*` origins alongside credentials.
 */
export function createCorsOptions(allowedOrigins: readonly string[]): CorsOptions {
  const allowSet = new Set(allowedOrigins);

  return {
    origin: (origin, callback) => {
      // Allow non-browser/server-to-server requests (health probes, Render checks) with no Origin header.
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowSet.has(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept", "Idempotency-Key"],
  };
}
