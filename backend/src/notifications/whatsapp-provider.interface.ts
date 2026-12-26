export const WHATSAPP_PROVIDER_TOKEN = Symbol("WHATSAPP_PROVIDER");

export interface SendWhatsappTemplateInput {
  phone: string;
  templateId: string;
  bodyParameters: string[];
}

export interface WhatsappProvider {
  isConfigured(): boolean;
  sendTemplateMessage(input: SendWhatsappTemplateInput): Promise<void>;
}
