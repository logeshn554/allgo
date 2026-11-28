import { z } from 'zod';

export const NodeEnvSchema = z
  .enum(['development', 'staging', 'production', 'test'])
  .default('development');
export type NodeEnv = z.infer<typeof NodeEnvSchema>;

const OptionalBoolEnv = z
  .enum(['true', 'false', '1', '0', 'yes', 'no'])
  .transform((v) => v === 'true' || v === '1' || v === 'yes')
  .optional();

export const ApiEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1).optional(),
  REDIS_URL: z.string().min(1).optional(),
  JWT_SECRET: z.string().optional(),
  OTP_PEPPER: z.string().optional(),
  JWT_PRIVATE_KEY: z.string().optional(),
  JWT_PUBLIC_KEY: z.string().optional(),
  CORS_ORIGIN: z.string().optional(),
  // Global Auth Policy Env Controls
  AUTH_PHONE_ENABLED: OptionalBoolEnv,
  AUTH_EMAIL_ENABLED: OptionalBoolEnv,
  AUTH_GOOGLE_ENABLED: OptionalBoolEnv,
  AUTH_OAUTH_ENABLED: OptionalBoolEnv,
  AUTH_PASSWORD_ENABLED: OptionalBoolEnv,
  AUTH_OTP_ENABLED: OptionalBoolEnv,
  AUTH_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_TWO_FACTOR_POLICY: z
    .enum(['DISABLED', 'OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'])
    .optional(),
  AUTH_TWO_STEP_METHODS: z.string().optional(),
  // Per-App Auth Env Overrides (e.g. AUTH_APP_CUSTOMER_CHANNELS=phone, AUTH_APP_CUSTOMER_MODES=otp)
  AUTH_APP_CUSTOMER_CHANNELS: z.string().optional(),
  AUTH_APP_CUSTOMER_MODES: z.string().optional(),
  AUTH_APP_CUSTOMER_TWO_FACTOR_POLICY: z
    .enum(['DISABLED', 'OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'])
    .optional(),
  AUTH_APP_CUSTOMER_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_CUSTOMER_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_APP_MERCHANT_CHANNELS: z.string().optional(),
  AUTH_APP_MERCHANT_MODES: z.string().optional(),
  AUTH_APP_MERCHANT_TWO_FACTOR_POLICY: z
    .enum(['DISABLED', 'OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'])
    .optional(),
  AUTH_APP_MERCHANT_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_MERCHANT_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_APP_PARTNER_CHANNELS: z.string().optional(),
  AUTH_APP_PARTNER_MODES: z.string().optional(),
  AUTH_APP_PARTNER_TWO_FACTOR_POLICY: z
    .enum(['DISABLED', 'OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'])
    .optional(),
  AUTH_APP_PARTNER_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_PARTNER_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_APP_HUB_CHANNELS: z.string().optional(),
  AUTH_APP_HUB_MODES: z.string().optional(),
  AUTH_APP_HUB_TWO_FACTOR_POLICY: z
    .enum(['DISABLED', 'OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'])
    .optional(),
  AUTH_APP_HUB_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_HUB_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_APP_ADMIN_CHANNELS: z.string().optional(),
  AUTH_APP_ADMIN_MODES: z.string().optional(),
  AUTH_APP_ADMIN_TWO_FACTOR_POLICY: z
    .enum(['DISABLED', 'OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'])
    .optional(),
  AUTH_APP_ADMIN_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  GOOGLE_MAPS_SERVER_API_KEY: z.string().optional(),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  FIREBASE_SERVICE_ACCOUNT_KEY: z.string().optional(),
  SMS_GATEWAY_API_KEY: z.string().optional(),
  GCS_BUCKET_NAME: z.string().optional(),
  KMS_KEY_ID: z.string().optional(),
  DISPATCH_SEARCH_RADIUS_KM: z.coerce.number().positive().default(5),
  DISPATCH_MATCH_TIMEOUT_SEC: z.coerce.number().positive().default(20),
});

export type ApiEnv = z.infer<typeof ApiEnvSchema>;

export function validateApiEnv(raw: Record<string, string | undefined> = process.env): ApiEnv {
  const parsed = ApiEnvSchema.parse(raw);

  if (parsed.NODE_ENV === 'production') {
    if (!parsed.JWT_SECRET || parsed.JWT_SECRET.length < 32) {
      throw new Error(
        'FATAL: JWT_SECRET must be set and at least 32 characters long in production.',
      );
    }
    if (!parsed.OTP_PEPPER || parsed.OTP_PEPPER.length < 16) {
      throw new Error(
        'FATAL: OTP_PEPPER must be set and at least 16 characters long in production.',
      );
    }
    if (!parsed.DATABASE_URL) {
      throw new Error('FATAL: DATABASE_URL must be configured in production.');
    }
    if (!parsed.REDIS_URL) {
      throw new Error('FATAL: REDIS_URL must be configured in production.');
    }
    if (!parsed.RAZORPAY_KEY_ID || !parsed.RAZORPAY_KEY_SECRET) {
      throw new Error('FATAL: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set in production.');
    }
    if (!parsed.GOOGLE_MAPS_SERVER_API_KEY && !parsed.GOOGLE_MAPS_API_KEY) {
      throw new Error('FATAL: GOOGLE_MAPS_SERVER_API_KEY must be set in production.');
    }
    if (!parsed.FIREBASE_SERVICE_ACCOUNT_KEY) {
      throw new Error('FATAL: FIREBASE_SERVICE_ACCOUNT_KEY must be set in production.');
    }
    if (!parsed.SMS_GATEWAY_API_KEY) {
      throw new Error('FATAL: SMS_GATEWAY_API_KEY must be set in production.');
    }
    if (!parsed.GCS_BUCKET_NAME) {
      throw new Error('FATAL: GCS_BUCKET_NAME must be set in production.');
    }
    if (!parsed.KMS_KEY_ID) {
      throw new Error('FATAL: KMS_KEY_ID must be set in production.');
    }
  }

  return parsed;
}

export const DispatchEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),
  JWT_PUBLIC_KEY: z.string().optional(),
  GOOGLE_MAPS_SERVER_API_KEY: z.string().optional(),
  DISPATCH_SEARCH_RADIUS_KM: z.coerce.number().positive().default(5),
  DISPATCH_MATCH_TIMEOUT_SEC: z.coerce.number().positive().default(20),
});

export type DispatchEnv = z.infer<typeof DispatchEnvSchema>;

export function validateDispatchEnv(
  raw: Record<string, string | undefined> = process.env,
): DispatchEnv {
  return DispatchEnvSchema.parse(raw);
}

export const WebhooksEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  PORT: z.coerce.number().int().positive().default(3002),
  REDIS_URL: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET_FALLBACK: z.string().optional(),
  GCP_PROJECT_ID: z.string().optional(),
});

export type WebhooksEnv = z.infer<typeof WebhooksEnvSchema>;

export function validateWebhooksEnv(
  raw: Record<string, string | undefined> = process.env,
): WebhooksEnv {
  const parsed = WebhooksEnvSchema.parse(raw);
  if (
    parsed.NODE_ENV === 'production' &&
    (!parsed.RAZORPAY_WEBHOOK_SECRET || parsed.RAZORPAY_WEBHOOK_SECRET.length < 16)
  ) {
    throw new Error('FATAL: RAZORPAY_WEBHOOK_SECRET is missing or insecure in production.');
  }
  return parsed;
}

export const AdminEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  PORT: z.coerce.number().int().positive().default(3003),
  NEXT_PUBLIC_API_URL: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),
});

export type AdminEnv = z.infer<typeof AdminEnvSchema>;

export function validateAdminEnv(raw: Record<string, string | undefined> = process.env): AdminEnv {
  return AdminEnvSchema.parse(raw);
}

export const MobileEnvSchema = z.object({
  EXPO_PUBLIC_API_URL: z.string().url().default('http://localhost:3000/v1'),
  EXPO_PUBLIC_WS_URL: z.string().default('ws://localhost:3000/delivery'),
  EXPO_PUBLIC_GOOGLE_MAPS_KEY: z.string().optional(),
});

export type MobileEnv = z.infer<typeof MobileEnvSchema>;

export function validateMobileEnv(raw: Record<string, string | undefined> = {}): MobileEnv {
  return MobileEnvSchema.parse(raw);
}

export type AuthEnvTwoFactorPolicy =
  | 'DISABLED'
  | 'OPTIONAL'
  | 'REQUIRED_FOR_ADMINS'
  | 'REQUIRED_FOR_ALL';

export interface AppAuthEnvOverride {
  phoneEnabled?: boolean;
  emailEnabled?: boolean;
  oauthEnabled?: boolean;
  allowedOAuthProviders?: string[];
  passwordEnabled?: boolean;
  otpEnabled?: boolean;
  allowSelfSignup?: boolean;
  twoFactorPolicy?: AuthEnvTwoFactorPolicy;
  twoStepMethods?: Array<'totp' | 'phone_otp' | 'email_otp'>;
}

function parseOptionalEnvBool(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return undefined;
}

function parseCsvTokens(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'none') return [];
  return trimmed
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function extractAppAuthEnvOverride(
  appId: string,
  raw: Record<string, string | undefined> = process.env,
): AppAuthEnvOverride {
  const override: AppAuthEnvOverride = {};

  // 1. Global env defaults
  const globalPhone = parseOptionalEnvBool(raw.AUTH_PHONE_ENABLED);
  const globalEmail = parseOptionalEnvBool(raw.AUTH_EMAIL_ENABLED);
  const globalGoogle = parseOptionalEnvBool(raw.AUTH_GOOGLE_ENABLED);
  const globalOAuth = parseOptionalEnvBool(raw.AUTH_OAUTH_ENABLED);
  const globalPassword = parseOptionalEnvBool(raw.AUTH_PASSWORD_ENABLED);
  const globalOtp = parseOptionalEnvBool(raw.AUTH_OTP_ENABLED);
  const globalSignup = parseOptionalEnvBool(raw.AUTH_ALLOW_SELF_SIGNUP);
  const global2fa = raw.AUTH_TWO_FACTOR_POLICY?.trim() as AuthEnvTwoFactorPolicy | undefined;
  const globalTwoStep = parseCsvTokens(raw.AUTH_TWO_STEP_METHODS);

  if (globalPhone !== undefined) override.phoneEnabled = globalPhone;
  if (globalEmail !== undefined) override.emailEnabled = globalEmail;
  if (globalOAuth !== undefined) override.oauthEnabled = globalOAuth;
  if (globalGoogle !== undefined) {
    if (globalGoogle) {
      override.oauthEnabled = override.oauthEnabled ?? true;
      override.allowedOAuthProviders = ['google'];
    } else {
      override.allowedOAuthProviders = ['github', 'apple', 'microsoft'];
    }
  }
  if (globalPassword !== undefined) override.passwordEnabled = globalPassword;
  if (globalOtp !== undefined) override.otpEnabled = globalOtp;
  if (globalSignup !== undefined) override.allowSelfSignup = globalSignup;
  if (
    global2fa &&
    ['DISABLED', 'OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'].includes(global2fa)
  ) {
    override.twoFactorPolicy = global2fa;
  }
  if (globalTwoStep !== undefined) {
    override.twoStepMethods = globalTwoStep.filter(
      (m): m is 'totp' | 'phone_otp' | 'email_otp' =>
        m === 'totp' || m === 'phone_otp' || m === 'email_otp',
    );
  }

  // 2. Per-app env overrides (take strict precedence over global env defaults)
  const prefix = `AUTH_APP_${appId.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
  const channels = parseCsvTokens(raw[`${prefix}_CHANNELS`]);
  if (channels !== undefined) {
    override.phoneEnabled = channels.includes('phone');
    override.emailEnabled = channels.includes('email');
    const oauthList = channels.filter((c) => c !== 'phone' && c !== 'email');
    override.oauthEnabled = oauthList.length > 0;
    override.allowedOAuthProviders = oauthList;
  }

  const modes = parseCsvTokens(raw[`${prefix}_MODES`]);
  if (modes !== undefined) {
    override.passwordEnabled = modes.includes('password');
    override.otpEnabled = modes.includes('otp');
  }

  const app2fa = raw[`${prefix}_TWO_FACTOR_POLICY`]?.trim() as AuthEnvTwoFactorPolicy | undefined;
  if (
    app2fa &&
    ['DISABLED', 'OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'].includes(app2fa)
  ) {
    override.twoFactorPolicy = app2fa;
  }

  const appTwoStep = parseCsvTokens(raw[`${prefix}_TWO_STEP_METHODS`]);
  if (appTwoStep !== undefined) {
    override.twoStepMethods = appTwoStep.filter(
      (m): m is 'totp' | 'phone_otp' | 'email_otp' =>
        m === 'totp' || m === 'phone_otp' || m === 'email_otp',
    );
  }

  const appSignup = parseOptionalEnvBool(raw[`${prefix}_ALLOW_SELF_SIGNUP`]);
  if (appSignup !== undefined) {
    override.allowSelfSignup = appSignup;
  }

  return override;
}
