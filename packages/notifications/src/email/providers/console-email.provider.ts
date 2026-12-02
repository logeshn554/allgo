import type { EmailProvider, SendEmailInput, SendEmailResult } from '../email-provider.interface';

export class ConsoleEmailProvider implements EmailProvider {
  readonly name = 'console' as const;

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    console.info(`[DEV EMAIL] to=${input.to} subject="${input.subject}" body="${input.text}"`);
    return {
      provider: this.name,
      accepted: true,
    };
  }
}
