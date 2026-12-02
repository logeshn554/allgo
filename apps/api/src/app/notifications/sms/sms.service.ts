import { Inject, Injectable, Logger } from '@nestjs/common';
import type { SendSmsInput, SendSmsResult, SmsProvider } from '@org/notifications';

export const SMS_PROVIDER = Symbol('SMS_PROVIDER');

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(@Inject(SMS_PROVIDER) private readonly provider: SmsProvider) {}

  get activeProvider(): string {
    return this.provider.name;
  }

  async sendSms(input: SendSmsInput): Promise<SendSmsResult> {
    const result = await this.provider.sendSms(input);
    this.logger.log(
      `SMS dispatched via ${result.provider} to ${input.to} (accepted=${result.accepted}, messageId=${result.messageId ?? 'n/a'})`,
    );
    return result;
  }

  sendOtp(to: string, code: string, appId: string): Promise<SendSmsResult> {
    return this.sendSms({
      to,
      body: `Your AllGo (${appId}) verification code is ${code}. It expires in 5 minutes.`,
    });
  }
}
