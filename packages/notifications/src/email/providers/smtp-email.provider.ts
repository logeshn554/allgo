import nodemailer, { type Transporter } from 'nodemailer';
import type { EmailProvider, SendEmailInput, SendEmailResult } from '../email-provider.interface';

export interface SmtpEmailConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export class SmtpEmailProvider implements EmailProvider {
  readonly name = 'smtp' as const;
  private transporter: Transporter | null = null;

  constructor(private readonly config: SmtpEmailConfig) {}

  private getTransporter(): Transporter {
    if (this.transporter) return this.transporter;

    const { host, port, secure, user, pass } = this.config;
    if (!host || !user || !pass) {
      throw new Error(
        'SMTP email provider is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS (Google App Password).',
      );
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user,
        pass,
      },
    });
    return this.transporter;
  }

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const transporter = this.getTransporter();
    const fromAddress = this.config.from || this.config.user;

    const info = await transporter.sendMail({
      from: fromAddress,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    return {
      provider: this.name,
      accepted: true,
      messageId: info.messageId,
    };
  }
}
