import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createEmailProvider,
  createSmsProvider,
  type EmailProvider,
  type EmailProviderType,
  type SmsProvider,
  type SmsProviderType,
} from '@org/notifications';
import { EMAIL_PROVIDER, EmailService } from './email/email.service';
import { SMS_PROVIDER, SmsService } from './sms/sms.service';

export function buildSmsProviderFromConfig(configService: ConfigService): SmsProvider {
  return createSmsProvider({
    provider: configService.get<SmsProviderType>('sms.provider'),
    twilio: {
      accountSid: configService.get<string>('sms.twilio.accountSid') ?? '',
      authToken: configService.get<string>('sms.twilio.authToken') ?? '',
      fromNumber: configService.get<string>('sms.twilio.fromNumber') ?? '',
      messagingServiceSid: configService.get<string>('sms.twilio.messagingServiceSid') ?? '',
    },
  });
}

export function buildEmailProviderFromConfig(configService: ConfigService): EmailProvider {
  return createEmailProvider({
    provider: configService.get<EmailProviderType>('email.provider'),
    smtp: {
      host: configService.get<string>('email.smtp.host') ?? 'smtp.gmail.com',
      port: configService.get<number>('email.smtp.port') ?? 465,
      secure: configService.get<boolean>('email.smtp.secure') ?? true,
      user: configService.get<string>('email.smtp.user') ?? '',
      pass: configService.get<string>('email.smtp.pass') ?? '',
      from: configService.get<string>('email.smtp.from') ?? '',
    },
  });
}

@Module({
  providers: [
    {
      provide: SMS_PROVIDER,
      inject: [ConfigService],
      useFactory: buildSmsProviderFromConfig,
    },
    {
      provide: EMAIL_PROVIDER,
      inject: [ConfigService],
      useFactory: buildEmailProviderFromConfig,
    },
    SmsService,
    EmailService,
  ],
  exports: [SmsService, EmailService],
})
export class NotificationsModule {}
