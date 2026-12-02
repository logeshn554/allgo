import { Inject, Injectable } from '@nestjs/common';
import type { EmailProvider, SendEmailInput, SendEmailResult } from '@org/notifications';

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

@Injectable()
export class EmailService {
  constructor(@Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider) {}

  get activeProvider(): string {
    return this.provider.name;
  }

  sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    return this.provider.sendEmail(input);
  }

  sendOtp(to: string, code: string, appId: string): Promise<SendEmailResult> {
    return this.provider.sendEmail({
      to,
      subject: `Your AllGo (${appId}) verification code`,
      text: `Your AllGo (${appId}) verification code is ${code}. It expires in 5 minutes.`,
      html: `<p>Your AllGo (<strong>${appId}</strong>) verification code is <strong>${code}</strong>.</p><p>It expires in 5 minutes.</p>`,
    });
  }
}
