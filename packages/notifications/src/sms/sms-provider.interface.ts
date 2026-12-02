export type SmsProviderType = 'twilio' | 'console';

export interface SendSmsInput {
  to: string;
  body: string;
}

export interface SendSmsResult {
  provider: SmsProviderType;
  accepted: boolean;
  messageId?: string;
}

export interface SmsProvider {
  readonly name: SmsProviderType;
  sendSms(input: SendSmsInput): Promise<SendSmsResult>;
}
