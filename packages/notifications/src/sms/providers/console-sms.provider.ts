import type { SendSmsInput, SendSmsResult, SmsProvider } from '../sms-provider.interface';

export class ConsoleSmsProvider implements SmsProvider {
  readonly name = 'console' as const;

  async sendSms(input: SendSmsInput): Promise<SendSmsResult> {
    console.info(`[DEV SMS] to=${input.to} body="${input.body}"`);
    return {
      provider: this.name,
      accepted: true,
    };
  }
}
