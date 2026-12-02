import { ConsoleSmsProvider } from './providers/console-sms.provider';
import { TwilioSmsProvider, type TwilioSmsConfig } from './providers/twilio-sms.provider';
import type { SmsProvider, SmsProviderType } from './sms-provider.interface';

export interface SmsFactoryConfig {
  provider?: SmsProviderType;
  twilio: TwilioSmsConfig;
}

export function createSmsProvider(config: SmsFactoryConfig): SmsProvider {
  const hasTwilioCreds = Boolean(
    config.twilio.accountSid &&
    config.twilio.authToken &&
    (config.twilio.fromNumber || config.twilio.messagingServiceSid),
  );
  const selected: SmsProviderType = config.provider ?? (hasTwilioCreds ? 'twilio' : 'console');

  if (selected === 'twilio') {
    return new TwilioSmsProvider(config.twilio);
  }

  return new ConsoleSmsProvider();
}
