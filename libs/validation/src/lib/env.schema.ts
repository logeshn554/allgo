import { z } from 'zod';

export const NodeEnvSchema = z
  .enum(['development', 'staging', 'production', 'test'])
  .default('development');
export type NodeEnv = z.infer<typeof NodeEnvSchema>;

const OptionalBoolEnv = z
  .enum(['true', 'false', '1', '0', 'yes', 'no'])
  .transform((v) => v === 'true' || v === '1' || v === 'yes')
  .optional();

const BooleanFlagEnv = z.union([
  z.boolean(),
  z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1'),
]);

export const TwoFactorPolicySchema = z.enum([
  'DISABLED',
  'OPTIONAL',
  'REQUIRED_FOR_ADMINS',
  'REQUIRED_FOR_ALL',
]);
export type TwoFactorPolicy = z.infer<typeof TwoFactorPolicySchema>;

export const TwoStepMethodSchema = z.enum(['totp', 'phone_otp', 'email_otp']);
export type TwoStepMethodType = z.infer<typeof TwoStepMethodSchema>;

export const ApiEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  PORT: z.coerce.number().int().positive().default(3333),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  CORS_ORIGINS: z
    .string()
    .default(
      'http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003',
    ),
  CORS_ORIGIN: z.string().optional(),
  JWT_SECRET: z
    .string()
    .min(16)
    .default('allgo_local_dev_jwt_secret_must_be_at_least_32_characters_long'),
  JWT_PRIVATE_KEY: z.string().optional(),
  JWT_PUBLIC_KEY: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-in-production'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-in-production'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  OTP_PEPPER: z.string().min(16).default('allgo_local_dev_otp_pepper_secret_min_16'),
  FIELD_ENCRYPTION_KEY: z.string().optional(),
  FIELD_HMAC_KEY: z.string().optional(),
  SWAGGER_ENABLED: BooleanFlagEnv.default(true),
  // Global Auth Policy Controls
  AUTH_PHONE_ENABLED: OptionalBoolEnv,
  AUTH_EMAIL_ENABLED: OptionalBoolEnv,
  AUTH_GOOGLE_ENABLED: OptionalBoolEnv,
  AUTH_OAUTH_ENABLED: OptionalBoolEnv,
  AUTH_PASSWORD_ENABLED: OptionalBoolEnv,
  AUTH_OTP_ENABLED: OptionalBoolEnv,
  AUTH_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_TWO_FACTOR_POLICY: TwoFactorPolicySchema.optional(),
  AUTH_TWO_STEP_METHODS: z.string().optional(),
  // Per-App Auth Overrides
  AUTH_APP_CUSTOMER_CHANNELS: z.string().optional(),
  AUTH_APP_CUSTOMER_MODES: z.string().optional(),
  AUTH_APP_CUSTOMER_TWO_FACTOR_POLICY: TwoFactorPolicySchema.optional(),
  AUTH_APP_CUSTOMER_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_CUSTOMER_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_APP_MERCHANT_CHANNELS: z.string().optional(),
  AUTH_APP_MERCHANT_MODES: z.string().optional(),
  AUTH_APP_MERCHANT_TWO_FACTOR_POLICY: TwoFactorPolicySchema.optional(),
  AUTH_APP_MERCHANT_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_MERCHANT_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_APP_DRIVER_CHANNELS: z.string().optional(),
  AUTH_APP_DRIVER_MODES: z.string().optional(),
  AUTH_APP_DRIVER_TWO_FACTOR_POLICY: TwoFactorPolicySchema.optional(),
  AUTH_APP_DRIVER_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_DRIVER_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_APP_PARTNER_CHANNELS: z.string().optional(),
  AUTH_APP_PARTNER_MODES: z.string().optional(),
  AUTH_APP_PARTNER_TWO_FACTOR_POLICY: TwoFactorPolicySchema.optional(),
  AUTH_APP_PARTNER_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_PARTNER_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  AUTH_APP_ADMIN_CHANNELS: z.string().optional(),
  AUTH_APP_ADMIN_MODES: z.string().optional(),
  AUTH_APP_ADMIN_TWO_FACTOR_POLICY: TwoFactorPolicySchema.optional(),
  AUTH_APP_ADMIN_TWO_STEP_METHODS: z.string().optional(),
  AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP: OptionalBoolEnv,
  // External integrations (optional in dev, enforced in prod where required)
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
  SMS_PROVIDER: z.enum(['twilio', 'console']).optional(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),
  TWILIO_MESSAGING_SERVICE_SID: z.string().optional(),
  EMAIL_PROVIDER: z.enum(['smtp', 'console']).optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_SECURE: OptionalBoolEnv,
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  GCS_BUCKET_NAME: z.string().optional(),
  KMS_KEY_ID: z.string().optional(),
  DISPATCH_SEARCH_RADIUS_KM: z.coerce.number().positive().default(5),
  DISPATCH_MATCH_TIMEOUT_SEC: z.coerce.number().positive().default(20),
});

export type ApiEnv = z.infer<typeof ApiEnvSchema>;

export function validateApiEnv(raw: Record<string, string | undefined> = {}): ApiEnv {
  const parsed = ApiEnvSchema.parse(raw);

  if (parsed.NODE_ENV === 'production') {
    if (parsed.JWT_ACCESS_SECRET.includes('dev-') || parsed.JWT_REFRESH_SECRET.includes('dev-')) {
      throw new Error('FATAL: Production JWT secrets must not use development defaults.');
    }
    if (parsed.OTP_PEPPER.includes('local_dev')) {
      throw new Error('FATAL: Production OTP_PEPPER must not use development defaults.');
    }
  }

  return parsed;
}

export const WebEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.string().url().default('http://localhost:3333'),
  NEXT_PUBLIC_WS_URL: z.string().default('ws://localhost:3333/delivery'),
  NEXT_PUBLIC_APP_ID: z.string().default('customer'),
});

export type WebEnv = z.infer<typeof WebEnvSchema>;

export const MobileEnvSchema = z.object({
  EXPO_PUBLIC_API_URL: z.string().url().default('http://localhost:3333'),
  EXPO_PUBLIC_WS_URL: z.string().default('ws://localhost:3333/delivery'),
  EXPO_PUBLIC_GOOGLE_MAPS_KEY: z.string().optional(),
});

export type MobileEnv = z.infer<typeof MobileEnvSchema>;

export interface AppAuthEnvOverride {
  phoneEnabled?: boolean;
  emailEnabled?: boolean;
  oauthEnabled?: boolean;
  allowedOAuthProviders?: string[];
  passwordEnabled?: boolean;
  otpEnabled?: boolean;
  allowSelfSignup?: boolean;
  twoFactorPolicy?: TwoFactorPolicy;
  twoStepMethods?: TwoStepMethodType[];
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
  raw: Record<string, string | undefined> = {},
): AppAuthEnvOverride {
  const override: AppAuthEnvOverride = {};

  const globalPhone = parseOptionalEnvBool(raw['AUTH_PHONE_ENABLED']);
  const globalEmail = parseOptionalEnvBool(raw['AUTH_EMAIL_ENABLED']);
  const globalGoogle = parseOptionalEnvBool(raw['AUTH_GOOGLE_ENABLED']);
  const globalOAuth = parseOptionalEnvBool(raw['AUTH_OAUTH_ENABLED']);
  const globalPassword = parseOptionalEnvBool(raw['AUTH_PASSWORD_ENABLED']);
  const globalOtp = parseOptionalEnvBool(raw['AUTH_OTP_ENABLED']);
  const globalSignup = parseOptionalEnvBool(raw['AUTH_ALLOW_SELF_SIGNUP']);
  const global2fa = raw['AUTH_TWO_FACTOR_POLICY']?.trim();
  const globalTwoStep = parseCsvTokens(raw['AUTH_TWO_STEP_METHODS']);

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
  if (global2fa && TwoFactorPolicySchema.safeParse(global2fa).success) {
    override.twoFactorPolicy = global2fa as TwoFactorPolicy;
  }
  if (globalTwoStep !== undefined) {
    override.twoStepMethods = globalTwoStep.filter(
      (m): m is TwoStepMethodType => TwoStepMethodSchema.safeParse(m).success,
    );
  }

  const normalizedKey = appId.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  const prefix = `AUTH_APP_${normalizedKey}`;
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

  const app2fa = raw[`${prefix}_TWO_FACTOR_POLICY`]?.trim();
  if (app2fa && TwoFactorPolicySchema.safeParse(app2fa).success) {
    override.twoFactorPolicy = app2fa as TwoFactorPolicy;
  }

  const appTwoStep = parseCsvTokens(raw[`${prefix}_TWO_STEP_METHODS`]);
  if (appTwoStep !== undefined) {
    override.twoStepMethods = appTwoStep.filter(
      (m): m is TwoStepMethodType => TwoStepMethodSchema.safeParse(m).success,
    );
  }

  const appSignup = parseOptionalEnvBool(raw[`${prefix}_ALLOW_SELF_SIGNUP`]);
  if (appSignup !== undefined) {
    override.allowSelfSignup = appSignup;
  }

  return override;
}
