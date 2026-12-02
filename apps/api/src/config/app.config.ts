import { registerAs } from '@nestjs/config';

export const appConfig = registerAs('app', () => ({
  nodeEnv: process.env['NODE_ENV'] ?? 'development',
  port: Number(process.env['PORT'] ?? 3333),
  corsOrigins: (
    process.env['CORS_ORIGINS'] ??
    'http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  swaggerEnabled: process.env['SWAGGER_ENABLED'] !== 'false',
}));

export const authConfig = registerAs('auth', () => ({
  accessSecret: process.env['JWT_ACCESS_SECRET'] ?? 'dev-access-secret-change-in-production',
  refreshSecret: process.env['JWT_REFRESH_SECRET'] ?? 'dev-refresh-secret-change-in-production',
  accessExpiresIn: process.env['JWT_ACCESS_EXPIRES_IN'] ?? '15m',
  refreshExpiresIn: process.env['JWT_REFRESH_EXPIRES_IN'] ?? '7d',
  otpPepper: process.env['OTP_PEPPER'] ?? 'allgo_local_dev_otp_pepper_secret_min_16',
}));

export const redisConfig = registerAs('redis', () => ({
  url: process.env['REDIS_URL'] ?? 'redis://localhost:6379',
}));

export const smsConfig = registerAs('sms', () => ({
  provider: process.env['SMS_PROVIDER'] as 'twilio' | 'console' | undefined,
  twilio: {
    accountSid: process.env['TWILIO_ACCOUNT_SID'] ?? '',
    authToken: process.env['TWILIO_AUTH_TOKEN'] ?? '',
    fromNumber: process.env['TWILIO_FROM_NUMBER'] ?? '',
    messagingServiceSid: process.env['TWILIO_MESSAGING_SERVICE_SID'] ?? '',
  },
}));

export const emailConfig = registerAs('email', () => ({
  provider: process.env['EMAIL_PROVIDER'] as 'smtp' | 'console' | undefined,
  smtp: {
    host: process.env['SMTP_HOST'] ?? 'smtp.gmail.com',
    port: Number(process.env['SMTP_PORT'] ?? 465),
    secure: process.env['SMTP_SECURE'] !== 'false',
    user: process.env['SMTP_USER'] ?? '',
    pass: process.env['SMTP_PASS'] ?? '',
    from: process.env['SMTP_FROM'] ?? process.env['SMTP_USER'] ?? '',
  },
}));
