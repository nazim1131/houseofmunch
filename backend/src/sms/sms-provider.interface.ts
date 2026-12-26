export interface SendTransactionalSmsInput {
  phone: string;
  templateId: string;
  message: string;
  variables?: Record<string, string>;
}

export const SMS_PROVIDER_TOKEN = Symbol("SMS_PROVIDER");

export interface SmsProvider {
  isConfigured(): boolean;
  sendOtp(phone: string, code: string, ttlSeconds: number): Promise<void>;
  sendTransactionalSms(input: SendTransactionalSmsInput): Promise<void>;
}
