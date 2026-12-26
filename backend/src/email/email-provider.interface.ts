export const EMAIL_PROVIDER_TOKEN = Symbol("EMAIL_PROVIDER");

export interface SendTransactionalEmailInput {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  textContent: string;
}

export interface EmailProvider {
  isConfigured(): boolean;
  sendTransactionalEmail(input: SendTransactionalEmailInput): Promise<void>;
}
