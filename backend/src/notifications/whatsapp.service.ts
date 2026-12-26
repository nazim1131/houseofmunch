import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { SendWhatsappTemplateInput, WhatsappProvider } from "./whatsapp-provider.interface";

/**
 * Configurable WhatsApp template provider abstraction.
 * Refuses live delivery honestly when WHATSAPP_PROVIDER / WHATSAPP_API_KEY credentials are not configured.
 */
@Injectable()
export class WhatsappService implements WhatsappProvider {
  private readonly providerName: string;
  private readonly apiKey: string;
  private readonly phoneNumberId: string;

  constructor(configService: ConfigService) {
    this.providerName = (configService.get<string>("whatsapp.provider") ?? "").trim();
    this.apiKey = (configService.get<string>("whatsapp.apiKey") ?? "").trim();
    this.phoneNumberId = (configService.get<string>("whatsapp.phoneNumberId") ?? "").trim();
  }

  isConfigured(): boolean {
    return this.providerName.length > 0 && this.apiKey.length > 0 && this.phoneNumberId.length > 0;
  }

  async sendTemplateMessage(_input: SendWhatsappTemplateInput): Promise<void> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        "WhatsApp notification provider is not configured yet.",
      );
    }

    throw new ServiceUnavailableException(
      `WhatsApp provider "${this.providerName}" template adapter is not yet enabled.`,
    );
  }
}
