import type { SendSmsInput, SendSmsResult, SmsProvider } from '../sms-provider.interface';

export interface TwilioSmsConfig {
  accountSid: string;
  authToken: string;
  fromNumber?: string;
  messagingServiceSid?: string;
  defaultCountryCode?: string;
}

function normalizeE164Phone(raw: string, defaultCountryCode = '+91'): string {
  const cleaned = raw.trim().replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  if (/^\d{10}$/.test(cleaned)) {
    const prefix = defaultCountryCode.startsWith('+')
      ? defaultCountryCode
      : `+${defaultCountryCode}`;
    return `${prefix}${cleaned}`;
  }
  if (/^\d{11,15}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return cleaned;
}

interface TwilioMessageResponse {
  sid?: string;
  status?: string;
  message?: string;
}

export class TwilioSmsProvider implements SmsProvider {
  readonly name = 'twilio' as const;

  constructor(private readonly config: TwilioSmsConfig) {}

  async sendSms(input: SendSmsInput): Promise<SendSmsResult> {
    const { accountSid, authToken, fromNumber, messagingServiceSid } = this.config;
    if (!accountSid || !authToken || (!fromNumber && !messagingServiceSid)) {
      throw new Error(
        'Twilio SMS provider is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER (or TWILIO_MESSAGING_SERVICE_SID).',
      );
    }

    const normalizedTo = normalizeE164Phone(input.to, this.config.defaultCountryCode ?? '+91');
    const params = new URLSearchParams();
    params.set('To', normalizedTo);
    params.set('Body', input.body);
    if (messagingServiceSid) {
      params.set('MessagingServiceSid', messagingServiceSid);
    } else if (fromNumber) {
      params.set('From', fromNumber);
    }

    const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const payload = (await response.json().catch(() => ({}))) as TwilioMessageResponse;
    if (!response.ok) {
      throw new Error(
        payload.message
          ? `Twilio SMS error: ${payload.message}`
          : `Twilio SMS failed (${response.status})`,
      );
    }

    return {
      provider: this.name,
      accepted: true,
      messageId: payload.sid,
    };
  }
}
