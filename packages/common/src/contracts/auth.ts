import { z } from 'zod';

export const AppIdSchema = z.enum(['customer', 'merchant', 'partner', 'hub', 'admin', 'default']);
export type AppId = z.infer<typeof AppIdSchema>;

export const CANONICAL_APP_IDS = ['customer', 'merchant', 'partner', 'hub', 'admin'] as const;

export const TwoFactorPolicySchema = z.enum([
  'DISABLED',
  'OPTIONAL',
  'REQUIRED_FOR_ADMINS',
  'REQUIRED_FOR_ALL',
]);
export type TwoFactorPolicyType = z.infer<typeof TwoFactorPolicySchema>;

export const TwoStepMethodSchema = z.enum(['totp', 'phone_otp', 'email_otp', 'backup_code']);
export type TwoStepMethod = z.infer<typeof TwoStepMethodSchema>;

export interface PublicAuthMethodsConfig {
  phoneEnabled: boolean;
  emailEnabled: boolean;
  passwordEnabled: boolean;
  otpEnabled: boolean;
  phoneOtp: boolean;
  emailPassword: boolean;
  emailOtp: boolean;
  phonePassword: boolean;
  oauth: boolean;
  allowSelfSignup: boolean;
  twoFactorPolicy: TwoFactorPolicyType;
  twoStepMethods: Array<'totp' | 'phone_otp' | 'email_otp'>;
}

export interface PublicOAuthProviderInfo {
  slug: string;
  displayName: string;
  providerType: 'OAUTH2' | 'OIDC';
  icon: string | null;
  configured: boolean;
}

export interface PublicAuthProvidersResponse {
  appId: string;
  methods: PublicAuthMethodsConfig;
  oauthProviders: PublicOAuthProviderInfo[];
}

export interface UserAppCredentialSummary {
  appId: string;
  hasPassword: boolean;
  twoFactorEnabled: boolean;
  twoFactorMethod: 'TOTP' | 'PHONE_OTP' | 'EMAIL_OTP' | null;
  lastLoginAt: string | null;
  lastLoginMethod: string | null;
}

export function normalizeAppId(raw?: string | null): string {
  const cleaned = (raw || '').trim().toLowerCase();
  if (!cleaned) return 'default';
  if (cleaned === 'customer-web' || cleaned === 'customer_mobile') return 'customer';
  if (cleaned === 'merchant-web' || cleaned === 'merchant_mobile') return 'merchant';
  if (cleaned === 'partner-web' || cleaned === 'partner_mobile') return 'partner';
  if (cleaned === 'hub-web' || cleaned === 'hub_mobile') return 'hub';
  if (cleaned === 'admin-web') return 'admin';
  return cleaned;
}
