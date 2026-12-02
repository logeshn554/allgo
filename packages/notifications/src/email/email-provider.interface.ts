export type EmailProviderType = 'smtp' | 'console';

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SendEmailResult {
  provider: EmailProviderType;
  accepted: boolean;
  messageId?: string;
}

export interface EmailProvider {
  readonly name: EmailProviderType;
  sendEmail(input: SendEmailInput): Promise<SendEmailResult>;
}
