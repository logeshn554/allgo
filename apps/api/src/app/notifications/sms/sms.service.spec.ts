import { randomInt, randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import {
  ConsoleEmailProvider,
  ConsoleSmsProvider,
  SmtpEmailProvider,
  TwilioSmsProvider,
} from '@org/notifications';
import { describe, expect, it, vi } from 'vitest';
import { EmailService } from '../email/email.service';
import { buildEmailProviderFromConfig, buildSmsProviderFromConfig } from '../notifications.module';
import { SmsService } from './sms.service';

describe('API NotificationsModule providers', () => {
  it('builds TwilioSmsProvider and ConsoleSmsProvider from ConfigService', () => {
    const consoleConfig = {
      get: vi.fn((key: string) => (key === 'sms.provider' ? 'console' : '')),
    } as unknown as ConfigService;
    expect(buildSmsProviderFromConfig(consoleConfig)).toBeInstanceOf(ConsoleSmsProvider);

    const mockToken = randomUUID();
    const twilioConfig = {
      get: vi.fn((key: string) => {
        if (key === 'sms.provider') return 'twilio';
        if (key === 'sms.twilio.accountSid') return 'AC123';
        if (key === 'sms.twilio.authToken') return mockToken;
        if (key === 'sms.twilio.fromNumber') return '+15005550006';
        return '';
      }),
    } as unknown as ConfigService;
    expect(buildSmsProviderFromConfig(twilioConfig)).toBeInstanceOf(TwilioSmsProvider);
  });

  it('builds SmtpEmailProvider and ConsoleEmailProvider from ConfigService', () => {
    const consoleConfig = {
      get: vi.fn((key: string) => (key === 'email.provider' ? 'console' : undefined)),
    } as unknown as ConfigService;
    expect(buildEmailProviderFromConfig(consoleConfig)).toBeInstanceOf(ConsoleEmailProvider);

    const mockCredential = randomUUID();
    const smtpConfig = {
      get: vi.fn((key: string) => {
        if (key === 'email.provider') return 'smtp';
        if (key === 'email.smtp.host') return 'smtp.gmail.com';
        if (key === 'email.smtp.port') return 465;
        if (key === 'email.smtp.secure') return true;
        if (key === 'email.smtp.user') return 'app@gmail.com';
        if (key === 'email.smtp.pass') return mockCredential;
        return '';
      }),
    } as unknown as ConfigService;
    expect(buildEmailProviderFromConfig(smtpConfig)).toBeInstanceOf(SmtpEmailProvider);
  });

  it('delegates OTP formatting to SmsService and EmailService', async () => {
    const smsOtp = String(randomInt(100_000, 999_999));
    const smsSend = vi.fn().mockResolvedValue({ provider: 'console', accepted: true });
    const smsService = new SmsService({ name: 'console', sendSms: smsSend });
    await smsService.sendOtp('+15005550001', smsOtp, 'customer');
    expect(smsSend).toHaveBeenCalledWith({
      to: '+15005550001',
      body: `Your AllGo (customer) verification code is ${smsOtp}. It expires in 5 minutes.`,
    });

    const emailOtp = String(randomInt(100_000, 999_999));
    const emailSend = vi.fn().mockResolvedValue({ provider: 'console', accepted: true });
    const emailService = new EmailService({ name: 'console', sendEmail: emailSend });
    await emailService.sendOtp('admin@allgo.dev', emailOtp, 'admin');
    expect(emailSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'admin@allgo.dev',
        subject: 'Your AllGo (admin) verification code',
        text: `Your AllGo (admin) verification code is ${emailOtp}. It expires in 5 minutes.`,
      }),
    );
  });
});
