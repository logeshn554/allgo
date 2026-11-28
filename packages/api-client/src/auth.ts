import type { PublicAuthProvidersResponse, UserAppCredentialSummary } from '@allgo/common';
import { getOrCreateWebDeviceId } from './device-id.js';

export interface DeviceStatusSummary {
  deviceId: string;
  isNewDevice: boolean;
  isTrusted: boolean;
  deviceName: string;
}

export interface KnownDeviceSession {
  id: string;
  userId: string;
  deviceId: string;
  appId?: string;
  platform: string;
  deviceName: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  loginMethod: string | null;
  isCurrent?: boolean;
  isTrusted?: boolean;
  trustedAt?: string | null;
  firstSeenAt?: string;
  lastActiveAt: string;
  createdAt: string;
  hasActiveSession?: boolean;
}

export interface AuthSecurityEvent {
  id: string;
  userId: string;
  appId: string;
  deviceId: string | null;
  eventType: string;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AuthSessionResult {
  authenticated?: boolean;
  accessToken?: string;
  refreshToken?: string;
  tokenType?: string;
  expiresIn?: number;
  deviceId?: string;
  deviceStatus?: DeviceStatusSummary;
  requiresTwoFactor?: boolean;
  twoFactorToken?: string;
  methods?: Array<'totp' | 'phone_otp' | 'email_otp' | 'backup_code'>;
  preferredMethod?: 'totp' | 'phone_otp' | 'email_otp' | 'backup_code';
  maskedPhone?: string | null;
  maskedEmail?: string | null;
  user?: {
    id: string;
    phone?: string;
    email?: string | null;
    fullName?: string | null;
    handle?: string | null;
    bio?: string | null;
    bannerUrl?: string | null;
    isPublicProfile?: boolean;
    isAutoName?: boolean;
    avatarUrl?: string | null;
    status: string;
    roles: string[];
    defaultLanguage?: string;
    hasPassword?: boolean;
    twoFactorEnabled?: boolean;
  };
}

export interface IdentifierLookupResponse {
  exists: boolean;
  identifierType: 'email' | 'phone';
  normalizedIdentifier: string;
  allowSelfSignup: boolean;
  hasPassword: boolean;
  twoFactorEnabled: boolean;
  availableMethods: {
    password: boolean;
    emailOtp: boolean;
    phoneOtp: boolean;
  };
}

export interface AuthHttpClient {
  get: <T>(endpoint: string, options?: RequestInit) => Promise<T>;
  post: <T>(endpoint: string, body?: unknown, options?: RequestInit) => Promise<T>;
  delete: <T>(endpoint: string, options?: RequestInit) => Promise<T>;
}

export function createAllGoAuthClient(
  client: AuthHttpClient,
  options: { baseUrl: string; appId: string; platform?: 'WEB' | 'ANDROID' | 'IOS' },
) {
  const { appId, platform = 'WEB' } = options;
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const appHeaders = { 'X-AllGo-App': appId };

  return {
    getPublicProviders: () =>
      client.get<PublicAuthProvidersResponse>(
        `/v1/auth/providers/public?app=${encodeURIComponent(appId)}`,
        { headers: appHeaders },
      ),

    lookupIdentifier: (identifier: string) =>
      client.post<IdentifierLookupResponse>(
        '/v1/auth/lookup',
        { identifier, appId },
        { headers: appHeaders },
      ),

    sendPhoneOtp: (phone: string) =>
      client.post<{ status: string; cooldownSeconds: number }>(
        '/v1/auth/otp/send',
        { phone, appId },
        { headers: appHeaders },
      ),

    verifyPhoneOtp: (phone: string, code: string, deviceId?: string, trustDevice = false) =>
      client.post<AuthSessionResult>(
        '/v1/auth/otp/verify',
        {
          phone,
          code,
          appId,
          platform,
          deviceId: deviceId || (platform === 'WEB' ? getOrCreateWebDeviceId() : undefined),
          trustDevice,
        },
        { headers: appHeaders },
      ),

    loginWithPassword: (
      identifier: string,
      password: string,
      deviceId?: string,
      trustDevice = false,
    ) =>
      client.post<AuthSessionResult>(
        '/v1/auth/password/login',
        {
          identifier,
          password,
          appId,
          platform,
          deviceId: deviceId || (platform === 'WEB' ? getOrCreateWebDeviceId() : undefined),
          trustDevice,
        },
        { headers: appHeaders },
      ),

    registerWithEmail: (email: string, password: string, fullName?: string, deviceId?: string) =>
      client.post<AuthSessionResult>(
        '/v1/auth/email/register',
        {
          email,
          password,
          fullName,
          appId,
          platform,
          deviceId: deviceId || (platform === 'WEB' ? getOrCreateWebDeviceId() : undefined),
        },
        { headers: appHeaders },
      ),

    sendEmailOtp: (email: string) =>
      client.post<{ status: string; cooldownSeconds: number }>(
        '/v1/auth/email/otp/send',
        { email, appId },
        { headers: appHeaders },
      ),

    verifyEmailOtp: (email: string, code: string, deviceId?: string, trustDevice = false) =>
      client.post<AuthSessionResult>(
        '/v1/auth/email/otp/verify',
        {
          email,
          code,
          appId,
          platform,
          deviceId: deviceId || (platform === 'WEB' ? getOrCreateWebDeviceId() : undefined),
          trustDevice,
        },
        { headers: appHeaders },
      ),

    sendTwoFactorOtp: (twoFactorToken: string, channel: 'phone' | 'email') =>
      client.post<{
        sent: boolean;
        channel: 'phone' | 'email';
        destination: string | null;
        expiresIn: number;
      }>('/v1/auth/2fa/send-otp', { twoFactorToken, channel }, { headers: appHeaders }),

    verifyTwoFactorLogin: (
      twoFactorToken: string,
      code: string,
      method?: 'totp' | 'phone_otp' | 'email_otp' | 'backup_code',
      isBackupCode = false,
      deviceId?: string,
    ) =>
      client.post<AuthSessionResult>(
        '/v1/auth/2fa/verify-login',
        { twoFactorToken, code, method, isBackupCode, platform, deviceId },
        { headers: appHeaders },
      ),

    forgotPassword: (identifier: string) =>
      client.post<{ status: string; cooldownSeconds: number }>(
        '/v1/auth/password/forgot',
        { identifier, appId },
        { headers: appHeaders },
      ),

    resetPassword: (identifier: string, code: string, newPassword: string) =>
      client.post<{ success: boolean; message: string }>(
        '/v1/auth/password/reset',
        { identifier, code, newPassword, appId },
        { headers: appHeaders },
      ),

    changeAppPassword: (targetAppId: string, newPassword: string, currentPassword?: string) =>
      client.post<{ success: boolean; appId: string }>(
        '/v1/auth/password/change',
        { appId: targetAppId, newPassword, currentPassword },
        { headers: { 'X-AllGo-App': targetAppId } },
      ),

    getAppCredentials: () =>
      client.get<{ credentials: UserAppCredentialSummary[] }>('/v1/auth/apps/credentials', {
        headers: appHeaders,
      }),

    getTwoFactorStatus: (targetAppId = appId) =>
      client.get<{
        appId: string;
        enabled: boolean;
        method: 'TOTP' | 'PHONE_OTP' | 'EMAIL_OTP' | null;
        backupCodesRemaining: number;
        policy: string;
        setupRequired: boolean;
      }>(`/v1/auth/2fa/status?app=${encodeURIComponent(targetAppId)}`, {
        headers: { 'X-AllGo-App': targetAppId },
      }),

    enableTwoStepOtp: (method: 'phone_otp' | 'email_otp', targetAppId = appId) =>
      client.post<{ enabled: boolean; method: string; appId: string }>(
        '/v1/auth/2fa/two-step/enable',
        { method, appId: targetAppId },
        { headers: { 'X-AllGo-App': targetAppId } },
      ),

    disableTwoStepOtp: (targetAppId = appId) =>
      client.post<{ enabled: boolean; appId: string }>(
        '/v1/auth/2fa/two-step/disable',
        { appId: targetAppId },
        { headers: { 'X-AllGo-App': targetAppId } },
      ),

    setupTotp: () =>
      client.post<{ secret: string; otpAuthUri: string }>(
        '/v1/auth/2fa/setup',
        {},
        { headers: appHeaders },
      ),

    enableTotp: (code: string, targetAppId = appId) =>
      client.post<{ enabled: boolean; backupCodes: string[] }>(
        '/v1/auth/2fa/enable',
        { code, appId: targetAppId },
        { headers: { 'X-AllGo-App': targetAppId } },
      ),

    disableTotp: (code: string, targetAppId = appId) =>
      client.post<{ enabled: boolean }>(
        '/v1/auth/2fa/disable',
        { code, appId: targetAppId },
        { headers: { 'X-AllGo-App': targetAppId } },
      ),

    exchangeOAuthCode: (code: string, deviceId?: string) =>
      client.post<AuthSessionResult>(
        '/v1/auth/oauth/exchange',
        { code, deviceId },
        { headers: appHeaders },
      ),

    getOAuthAuthorizeUrl: (providerSlug: string, redirectUrl: string) =>
      `${baseUrl}/v1/auth/oauth/${encodeURIComponent(providerSlug)}/authorize?app=${encodeURIComponent(appId)}&redirect=${encodeURIComponent(redirectUrl)}`,

    getMe: () => client.get<AuthSessionResult['user']>('/v1/auth/me', { headers: appHeaders }),

    listSessions: () =>
      client.get<{ sessions: KnownDeviceSession[] }>('/v1/auth/sessions', { headers: appHeaders }),

    trustDevice: (deviceId: string) =>
      client.post<{ success: boolean; deviceId: string; isTrusted: boolean }>(
        `/v1/auth/sessions/${encodeURIComponent(deviceId)}/trust`,
        {},
        { headers: appHeaders },
      ),

    untrustDevice: (deviceId: string) =>
      client.delete<{ success: boolean; deviceId: string; isTrusted: boolean }>(
        `/v1/auth/sessions/${encodeURIComponent(deviceId)}/trust`,
        { headers: appHeaders },
      ),

    revokeSession: (deviceId: string) =>
      client.delete<{ success: boolean }>(`/v1/auth/sessions/${encodeURIComponent(deviceId)}`, {
        headers: appHeaders,
      }),

    revokeOtherSessions: () =>
      client.delete<{ success: boolean; revokedCount: number }>('/v1/auth/sessions/others', {
        headers: appHeaders,
      }),

    revokeAllSessions: () =>
      client.delete<{ success: boolean }>('/v1/auth/sessions', { headers: appHeaders }),

    getSecurityEvents: (limit = 20) =>
      client.get<{ events: AuthSecurityEvent[] }>(
        `/v1/auth/security-events?limit=${encodeURIComponent(String(limit))}`,
        { headers: appHeaders },
      ),

    logout: () => client.post<{ success: boolean }>('/v1/auth/logout', {}, { headers: appHeaders }),
  };
}
