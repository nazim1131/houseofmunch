import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EmailProvider, SendTransactionalEmailInput } from "./email-provider.interface";

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const BREVO_ACCOUNT_ENDPOINT = "https://api.brevo.com/v3/account";
const BREVO_TIMEOUT_MS = 10_000;

function extractKeyFormatPrefix(trimmedKey: string): string {
  if (!trimmedKey) return "(empty)";
  const dashIndex = trimmedKey.indexOf("-");
  if (dashIndex > 0 && dashIndex <= 12) {
    return trimmedKey.slice(0, dashIndex + 1);
  }
  return `${trimmedKey.slice(0, Math.min(4, trimmedKey.length))}***`;
}

async function parseSafeBrevoError(
  response: Response,
): Promise<{ code?: string; message?: string }> {
  try {
    const rawText = await response.text();
    if (!rawText) return {};
    const parsed = JSON.parse(rawText) as { code?: unknown; message?: unknown };
    return {
      code: typeof parsed.code === "string" ? parsed.code.slice(0, 80) : undefined,
      message: typeof parsed.message === "string" ? parsed.message.slice(0, 300) : undefined,
    };
  } catch {
    return {};
  }
}

@Injectable()
export class BrevoEmailProvider implements EmailProvider, OnModuleInit {
  private readonly logger = new Logger(BrevoEmailProvider.name);
  private readonly apiKey: string;
  private readonly senderEmail: string;
  private readonly senderName: string;
  private readonly hasEdgeWhitespace: boolean;

  constructor(private readonly configService: ConfigService) {
    const rawKey = configService.get<string>("BREVO_API_KEY");
    const trimmedFromConfig = (configService.get<string>("email.brevoApiKey") ?? "").trim();
    this.apiKey = trimmedFromConfig || (rawKey ?? "").trim();
    this.hasEdgeWhitespace = typeof rawKey === "string" && rawKey !== rawKey.trim();
    this.senderEmail = (configService.get<string>("email.brevoSenderEmail") ?? "").trim();
    this.senderName = (
      configService.get<string>("email.brevoSenderName") ?? "House Of Munch"
    ).trim();
  }

  onModuleInit(): void {
    const prefix = extractKeyFormatPrefix(this.apiKey);
    this.logger.log(
      `Brevo email config: configured=${this.isConfigured()}, keyPrefix=${prefix}, keyLength=${this.apiKey.length}, hasEdgeWhitespace=${this.hasEdgeWhitespace}, senderConfigured=${this.senderEmail.length > 0}`,
    );
    if (prefix.startsWith("xsmtpsib-")) {
      this.logger.warn(
        "Brevo key uses SMTP key prefix (xsmtpsib-); REST API /v3/smtp/email requires an API key (xkeysib-).",
      );
    }
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0 && this.senderEmail.length > 0;
  }

  /**
   * Local/internal diagnostic helper for validating API key reachability against Brevo GET /v3/account.
   * Not exposed via any public HTTP controller.
   */
  async validateAccountConnectivity(): Promise<{
    status: number;
    ok: boolean;
    code?: string;
    message?: string;
  }> {
    if (!this.apiKey) {
      return { status: 0, ok: false, code: "not_configured", message: "BREVO_API_KEY is empty." };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), BREVO_TIMEOUT_MS);
    try {
      const response = await fetch(BREVO_ACCOUNT_ENDPOINT, {
        method: "GET",
        headers: {
          "api-key": this.apiKey,
          Accept: "application/json",
        },
        signal: controller.signal,
      });

      if (response.ok) {
        return { status: response.status, ok: true };
      }
      const details = await parseSafeBrevoError(response);
      return { status: response.status, ok: false, ...details };
    } finally {
      clearTimeout(timer);
    }
  }

  async sendTransactionalEmail(input: SendTransactionalEmailInput): Promise<void> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        "Email delivery service is not configured yet. Configure Brevo credentials to send OTP emails.",
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), BREVO_TIMEOUT_MS);

    try {
      const response = await fetch(BREVO_ENDPOINT, {
        method: "POST",
        headers: {
          "api-key": this.apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: {
            email: this.senderEmail,
            name: this.senderName || "House Of Munch",
          },
          to: [
            {
              email: input.toEmail,
              ...(input.toName ? { name: input.toName } : {}),
            },
          ],
          subject: input.subject,
          htmlContent: input.htmlContent,
          textContent: input.textContent,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const details = await parseSafeBrevoError(response);
        const detailSummary = [
          details.code ? `code=${details.code}` : "",
          details.message ? details.message : "",
        ]
          .filter(Boolean)
          .join(": ");
        this.logger.error(
          detailSummary
            ? `Brevo transactional email rejected with HTTP ${response.status} (${detailSummary}).`
            : `Brevo transactional email rejected with HTTP ${response.status}.`,
        );
        throw new ServiceUnavailableException(
          "Unable to send verification email right now. Please try again shortly.",
        );
      }
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      const isAbort = error instanceof Error && error.name === "AbortError";
      this.logger.error(
        isAbort
          ? "Brevo transactional email request timed out."
          : "Brevo transactional email request failed due to network error.",
      );
      throw new ServiceUnavailableException(
        "Unable to send verification email right now. Please try again shortly.",
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
