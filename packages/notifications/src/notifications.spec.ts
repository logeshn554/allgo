import { randomInt, randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ConsoleEmailProvider,
  ConsoleSmsProvider,
  SmtpEmailProvider,
  TwilioSmsProvider,
  createEmailProvider,
  createSmsProvider,
} from './index';

describe('@org/notifications', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('selects ConsoleSmsProvider and TwilioSmsProvider via createSmsProvider', () => {
    expect(
      createSmsProvider({
        provider: 'console',
        twilio: { accountSid: '', authToken: '' },
      }),
    ).toBeInstanceOf(ConsoleSmsProvider);

    expect(
      createSmsProvider({
        provider: 'twilio',
        twilio: { accountSid: 'AC1', authToken: randomUUID(), fromNumber: '+15005550006' },
      }),
    ).toBeInstanceOf(TwilioSmsProvider);
  });

  it('sends SMS via Twilio REST API', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ sid: 'SM_999' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = new TwilioSmsProvider({
      accountSid: 'AC_TEST',
      authToken: randomUUID(),
      fromNumber: '+15005550006',
    });

    const otpCode = String(randomInt(100_000, 999_999));
    const res = await provider.sendSms({
      to: '9876543210',
      body: `Verification code ${otpCode}`,
    });
    expect(res).toEqual({ provider: 'twilio', accepted: true, messageId: 'SM_999' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.body).toContain('To=%2B919876543210');
  });

  it('selects ConsoleEmailProvider and SmtpEmailProvider via createEmailProvider', () => {
    expect(
      createEmailProvider({
        provider: 'console',
        smtp: { host: '', port: 465, secure: true, user: '', pass: '', from: '' },
      }),
    ).toBeInstanceOf(ConsoleEmailProvider);

    expect(
      createEmailProvider({
        provider: 'smtp',
        smtp: {
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          user: 'user@gmail.com',
          pass: randomUUID(),
          from: 'AllGo <user@gmail.com>',
        },
      }),
    ).toBeInstanceOf(SmtpEmailProvider);
  });

  it('sends email via nodemailer SMTP transport', async () => {
    const sendMailMock = vi.fn().mockResolvedValue({ messageId: '<msg-1@gmail.com>' });
    const createTransportSpy = vi
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail: sendMailMock } as never);

    const smtpCredential = randomUUID();
    const otpCode = String(randomInt(100_000, 999_999));

    const provider = new SmtpEmailProvider({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      user: 'sender@gmail.com',
      pass: smtpCredential,
      from: 'AllGo <sender@gmail.com>',
    });

    const res = await provider.sendEmail({
      to: 'user@example.com',
      subject: 'Your AllGo OTP',
      text: `Verification code: ${otpCode}`,
    });

    expect(createTransportSpy).toHaveBeenCalledWith({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: 'sender@gmail.com', pass: smtpCredential },
    });
    expect(sendMailMock).toHaveBeenCalledWith({
      from: 'AllGo <sender@gmail.com>',
      to: 'user@example.com',
      subject: 'Your AllGo OTP',
      text: `Verification code: ${otpCode}`,
      html: undefined,
    });
    expect(res).toEqual({
      provider: 'smtp',
      accepted: true,
      messageId: '<msg-1@gmail.com>',
    });
  });
});
