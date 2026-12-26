import { Injectable, Logger, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging, type MulticastMessage } from "firebase-admin/messaging";

export interface FcmOrderAlertPayload {
  type: "NEW_ORDER" | "NEW_ORDER_REMINDER" | "TEST_ALERT";
  orderId: string;
  orderNumber: string;
  totalRupees: number;
  customerName: string;
  status: string;
  reminderNumber?: number;
}

export interface FcmMulticastResult {
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
}

export interface FcmMessagingClient {
  sendEachForMulticast(message: MulticastMessage): Promise<{
    successCount: number;
    failureCount: number;
    responses: Array<{
      success: boolean;
      error?: { code?: string; message?: string };
    }>;
  }>;
}

const INVALID_TOKEN_ERROR_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

function maskToken(token: string): string {
  if (token.length <= 8) return "***";
  return `...${token.slice(-6)}`;
}

@Injectable()
export class FcmProviderService {
  private readonly logger = new Logger(FcmProviderService.name);
  private messagingClient: FcmMessagingClient | null = null;
  private initAttempted = false;

  constructor(@Optional() private readonly configService?: ConfigService) {}

  /**
   * Allows unit/E2E tests to inject a deterministic mock FCM client without live Firebase credentials.
   */
  setMessagingClientForTests(client: FcmMessagingClient | null): void {
    this.messagingClient = client;
    this.initAttempted = true;
  }

  private resolveCredentialConfig(): {
    projectId: string;
    clientEmail: string;
    privateKey: string;
  } | null {
    const rawJson = (
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON ??
      this.configService?.get<string>("FIREBASE_SERVICE_ACCOUNT_JSON") ??
      ""
    ).trim();

    if (rawJson.length > 0) {
      try {
        const parsed = JSON.parse(rawJson) as {
          project_id?: string;
          client_email?: string;
          private_key?: string;
        };
        if (parsed.project_id && parsed.client_email && parsed.private_key) {
          return {
            projectId: parsed.project_id.trim(),
            clientEmail: parsed.client_email.trim(),
            privateKey: parsed.private_key.replace(/\\n/g, "\n"),
          };
        }
      } catch {
        this.logger.warn("FIREBASE_SERVICE_ACCOUNT_JSON is invalid JSON; skipping FCM init.");
        return null;
      }
    }

    const projectId = (
      process.env.FIREBASE_PROJECT_ID ??
      this.configService?.get<string>("FIREBASE_PROJECT_ID") ??
      ""
    ).trim();
    const clientEmail = (
      process.env.FIREBASE_CLIENT_EMAIL ??
      this.configService?.get<string>("FIREBASE_CLIENT_EMAIL") ??
      ""
    ).trim();
    const rawKey = (
      process.env.FIREBASE_PRIVATE_KEY ??
      this.configService?.get<string>("FIREBASE_PRIVATE_KEY") ??
      ""
    ).trim();

    if (!projectId || !clientEmail || !rawKey) {
      return null;
    }

    return {
      projectId,
      clientEmail,
      privateKey: rawKey.replace(/\\n/g, "\n"),
    };
  }

  private getOrInitMessagingClient(): FcmMessagingClient | null {
    if (this.messagingClient) {
      return this.messagingClient;
    }
    if (this.initAttempted) {
      return null;
    }
    this.initAttempted = true;

    const creds = this.resolveCredentialConfig();
    if (!creds) {
      return null;
    }

    try {
      const appName = "house-of-munch-fcm";
      const existingApp = getApps().find((app) => app.name === appName);
      const app =
        existingApp ??
        initializeApp(
          {
            credential: cert({
              projectId: creds.projectId,
              clientEmail: creds.clientEmail,
              privateKey: creds.privateKey,
            }),
          },
          appName,
        );
      this.messagingClient = getMessaging(app);
      return this.messagingClient;
    } catch {
      this.logger.warn("Failed to initialize Firebase Admin SDK for FCM.");
      return null;
    }
  }

  isConfigured(): boolean {
    return this.getOrInitMessagingClient() !== null;
  }

  async sendOrderAlert(
    tokens: string[],
    payload: FcmOrderAlertPayload,
  ): Promise<FcmMulticastResult> {
    const uniqueTokens = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)));
    if (uniqueTokens.length === 0) {
      return { successCount: 0, failureCount: 0, invalidTokens: [] };
    }

    const client = this.getOrInitMessagingClient();
    if (!client) {
      throw new Error("FCM provider is not configured.");
    }

    const title =
      payload.type === "TEST_ALERT"
        ? "House of Munch — Test Alert"
        : payload.type === "NEW_ORDER_REMINDER"
          ? `Reminder #${payload.reminderNumber ?? 1}: Order #${payload.orderNumber}`
          : `New Paid Order #${payload.orderNumber}`;

    const body =
      payload.type === "TEST_ALERT"
        ? "Owner push notifications are configured and working."
        : `₹${payload.totalRupees.toLocaleString("en-IN")} from ${payload.customerName} — Tap to accept`;

    const response = await client.sendEachForMulticast({
      tokens: uniqueTokens,
      notification: {
        title,
        body,
      },
      data: {
        type: payload.type,
        orderId: payload.orderId,
        orderNumber: payload.orderNumber,
        total: String(payload.totalRupees),
        customerName: payload.customerName,
        status: payload.status,
        ...(payload.reminderNumber !== undefined
          ? { reminderNumber: String(payload.reminderNumber) }
          : {}),
      },
      android: {
        priority: "high",
        ttl: 300_000,
        notification: {
          channelId: "new-orders-urgent-v2",
          sound: "notificationtone",
          priority: "max",
          defaultVibrateTimings: false,
          vibrateTimingsMillis: [0, 350, 150, 350],
        },
      },
    });

    const invalidTokens: string[] = [];
    response.responses.forEach((item, index) => {
      if (!item.success) {
        const code = item.error?.code ?? "unknown";
        const token = uniqueTokens[index];
        if (INVALID_TOKEN_ERROR_CODES.has(code) && token) {
          invalidTokens.push(token);
        }
        this.logger.warn(`FCM delivery failed for token ${maskToken(token ?? "")} (${code}).`);
      }
    });

    return {
      successCount: response.successCount,
      failureCount: response.failureCount,
      invalidTokens,
    };
  }
}
