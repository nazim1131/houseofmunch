import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { SendTransactionalSmsInput, SmsProvider } from "./sms-provider.interface";

/**
 * Configurable SMS transport abstraction.
 * Until real SMS provider credentials (SMS_PROVIDER + SMS_API_KEY) and an approved DLT/template adapter are configured,
 * refuses delivery honestly with HTTP 503 and never fabricates delivery or logs secrets/OTPs.
 */
@Injectable()
export class SmsService implements SmsProvider {
  private readonly providerName: string;
  private readonly apiKey: string;

  constructor(configService: ConfigService) {
    this.providerName = (configService.get<string>("sms.provider") ?? "").trim();
    this.apiKey = (configService.get<string>("sms.apiKey") ?? "").trim();
  }

  isConfigured(): boolean {
    return this.providerName.length > 0 && this.apiKey.length > 0;
  }

  async sendOtp(_phone: string, _code: string, _ttlSeconds: number): Promise<void> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        "SMS delivery provider is not configured yet. Customer OTP delivery is unavailable.",
      );
    }

    throw new ServiceUnavailableException(
      `SMS provider "${this.providerName}" adapter is not yet enabled.`,
    );
  }

  async sendTransactionalSms(_input: SendTransactionalSmsInput): Promise<void> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        "SMS delivery provider is not configured yet. Transactional SMS is unavailable.",
      );
    }

    throw new ServiceUnavailableException(
      `SMS provider "${this.providerName}" transactional template adapter is not yet enabled.`,
    );
  }
}
