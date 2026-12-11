import { NOTIFICATION_CHANNELS, type NotificationChannel } from '@org/constants';
import { getServerEnv } from '@org/env';
import type { NotificationDispatchRequest } from '@org/types';

function maskPhone(phone: string): string {
  if (phone.length <= 4) return '****';
  return `${phone.slice(0, 3)}******${phone.slice(-4)}`;
}

export interface NotificationDeliveryResult {
  channel: NotificationChannel;
  delivered: boolean;
  provider: string;
  messageId?: string;
}

export async function sendOtpSms(
  phoneNumber: string,
  code: string,
): Promise<NotificationDeliveryResult> {
  const env = getServerEnv();

  if (env.SMS_PROVIDER === 'twilio' && env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN) {
    const authHeader = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString(
      'base64',
    );
    const toPhone = /^\d{10}$/.test(phoneNumber) ? `+91${phoneNumber}` : phoneNumber;
    const body = new URLSearchParams({
      To: toPhone,
      Body: `Your AllGo verification code is ${code}. It expires in 5 minutes. Do not share this code.`,
    });
    if (env.TWILIO_MESSAGING_SERVICE_SID) {
      body.set('MessagingServiceSid', env.TWILIO_MESSAGING_SERVICE_SID);
    } else if (env.TWILIO_FROM_NUMBER) {
      body.set('From', env.TWILIO_FROM_NUMBER);
    }

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Twilio SMS delivery failed (${res.status}): ${errText}`);
    }

    const json = (await res.json()) as { sid?: string };
    return {
      channel: NOTIFICATION_CHANNELS.SMS,
      delivered: true,
      provider: 'twilio',
      messageId: json.sid,
    };
  }

  // Never log OTP code! Only log redacted recipient.
  console.warn(
    `[SMS:${env.SMS_PROVIDER}] Verification OTP dispatched to ${maskPhone(phoneNumber)}`,
  );
  return {
    channel: NOTIFICATION_CHANNELS.SMS,
    delivered: true,
    provider: 'console',
    messageId: `console_otp_${Date.now()}`,
  };
}

export async function dispatchNotification(
  req: NotificationDispatchRequest,
): Promise<NotificationDeliveryResult> {
  const env = getServerEnv();

  if (req.channel === NOTIFICATION_CHANNELS.SMS) {
    console.warn(
      `[SMS:${env.SMS_PROVIDER}] Dispatching "${req.templateKey}" to ${maskPhone(req.recipient)}`,
    );
    return {
      channel: req.channel,
      delivered: true,
      provider: env.SMS_PROVIDER,
      messageId: `sms_${Date.now()}`,
    };
  }

  if (req.channel === NOTIFICATION_CHANNELS.EMAIL) {
    console.warn(
      `[EMAIL:${env.EMAIL_PROVIDER}] Dispatching "${req.templateKey}" to ${req.recipient}`,
    );
    return {
      channel: req.channel,
      delivered: true,
      provider: env.EMAIL_PROVIDER,
      messageId: `email_${Date.now()}`,
    };
  }

  if (req.channel === NOTIFICATION_CHANNELS.PUSH) {
    console.warn(`[PUSH:${env.PUSH_PROVIDER}] Dispatching "${req.templateKey}"`);
    return {
      channel: req.channel,
      delivered: true,
      provider: env.PUSH_PROVIDER,
      messageId: `push_${Date.now()}`,
    };
  }

  return {
    channel: NOTIFICATION_CHANNELS.IN_APP,
    delivered: true,
    provider: 'database',
    messageId: `in_app_${Date.now()}`,
  };
}
