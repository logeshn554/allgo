import type { EmailProvider, EmailProviderType } from './email-provider.interface';
import { ConsoleEmailProvider } from './providers/console-email.provider';
import { SmtpEmailProvider, type SmtpEmailConfig } from './providers/smtp-email.provider';

export interface EmailFactoryConfig {
  provider?: EmailProviderType;
  smtp: SmtpEmailConfig;
}

export function createEmailProvider(config: EmailFactoryConfig): EmailProvider {
  const hasSmtpCreds = Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);
  const selected: EmailProviderType = config.provider ?? (hasSmtpCreds ? 'smtp' : 'console');

  if (selected === 'smtp') {
    return new SmtpEmailProvider(config.smtp);
  }

  return new ConsoleEmailProvider();
}
