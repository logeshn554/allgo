import { extractAppAuthEnvOverride } from '@allgo/env';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthManagerRepository, TwoFactorPolicy } from './data/auth-manager.repository.js';

export type TwoStepMethodType = 'totp' | 'phone_otp' | 'email_otp';

export interface EffectiveAppAuthPolicy {
  appId: string;
  phoneEnabled: boolean;
  emailEnabled: boolean;
  passwordEnabled: boolean;
  otpEnabled: boolean;
  oauthEnabled: boolean;
  allowedOAuthProviders: string[];
  allowSelfSignup: boolean;
  twoFactorPolicy: TwoFactorPolicy;
  twoStepMethods: TwoStepMethodType[];
  // Derived convenience flags
  phoneOtpEnabled: boolean;
  emailOtpEnabled: boolean;
  emailPasswordEnabled: boolean;
  phonePasswordEnabled: boolean;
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

@Injectable()
export class AppAuthPolicyService {
  constructor(private readonly authManagerRepo: AuthManagerRepository) {}

  async getEffectivePolicy(
    rawAppId?: string | null,
    envSource: Record<string, string | undefined> = process.env,
  ): Promise<EffectiveAppAuthPolicy> {
    const appId = normalizeAppId(rawAppId);
    const [globalSettings, dbAppSettings] = await Promise.all([
      this.authManagerRepo.getSettings(),
      appId !== 'default' ? this.authManagerRepo.getAppSettings(appId) : Promise.resolve(null),
    ]);

    // Base from global auth_settings
    let phoneEnabled = globalSettings.phoneOtpEnabled;
    let emailEnabled = globalSettings.emailPasswordEnabled || globalSettings.emailOtpEnabled;
    let passwordEnabled = globalSettings.emailPasswordEnabled;
    let otpEnabled = globalSettings.phoneOtpEnabled || globalSettings.emailOtpEnabled;
    let oauthEnabled = globalSettings.oauthEnabled;
    let allowedOAuthProviders = ['google', 'github', 'apple', 'microsoft'];
    let allowSelfSignup = globalSettings.allowSelfSignup;
    let twoFactorPolicy: TwoFactorPolicy = globalSettings.twoFactorPolicy;
    let twoStepMethods: TwoStepMethodType[] = ['totp', 'phone_otp', 'email_otp'];

    // Apply per-app DB settings if present
    if (dbAppSettings) {
      phoneEnabled = dbAppSettings.phoneEnabled;
      emailEnabled = dbAppSettings.emailEnabled;
      passwordEnabled = dbAppSettings.passwordEnabled;
      otpEnabled = dbAppSettings.otpEnabled;
      oauthEnabled = dbAppSettings.oauthEnabled;
      allowedOAuthProviders = dbAppSettings.allowedOAuthProviders;
      allowSelfSignup = dbAppSettings.allowSelfSignup;
      twoFactorPolicy = dbAppSettings.twoFactorPolicy;
      twoStepMethods = dbAppSettings.twoStepMethods;
    }

    // Apply strict .env overrides (env takes precedence when explicitly configured)
    const envOverride = extractAppAuthEnvOverride(appId, envSource);
    if (envOverride.phoneEnabled !== undefined) phoneEnabled = envOverride.phoneEnabled;
    if (envOverride.emailEnabled !== undefined) emailEnabled = envOverride.emailEnabled;
    if (envOverride.passwordEnabled !== undefined) passwordEnabled = envOverride.passwordEnabled;
    if (envOverride.otpEnabled !== undefined) otpEnabled = envOverride.otpEnabled;
    if (envOverride.oauthEnabled !== undefined) oauthEnabled = envOverride.oauthEnabled;
    if (envOverride.allowedOAuthProviders !== undefined) {
      allowedOAuthProviders = envOverride.allowedOAuthProviders;
    }
    if (envOverride.allowSelfSignup !== undefined) allowSelfSignup = envOverride.allowSelfSignup;
    if (envOverride.twoFactorPolicy !== undefined) twoFactorPolicy = envOverride.twoFactorPolicy;
    if (envOverride.twoStepMethods !== undefined) twoStepMethods = envOverride.twoStepMethods;

    // Respect global granular flags when app-specific override didn't force them
    const phoneOtpEnabled =
      phoneEnabled &&
      otpEnabled &&
      (envOverride.phoneEnabled !== undefined ||
        envOverride.otpEnabled !== undefined ||
        dbAppSettings !== null ||
        globalSettings.phoneOtpEnabled);
    const emailOtpEnabled =
      emailEnabled &&
      otpEnabled &&
      (envOverride.emailEnabled !== undefined ||
        envOverride.otpEnabled !== undefined ||
        dbAppSettings !== null ||
        globalSettings.emailOtpEnabled);
    const emailPasswordEnabled =
      emailEnabled &&
      passwordEnabled &&
      (envOverride.emailEnabled !== undefined ||
        envOverride.passwordEnabled !== undefined ||
        dbAppSettings !== null ||
        globalSettings.emailPasswordEnabled);
    const phonePasswordEnabled = phoneEnabled && passwordEnabled;

    return {
      appId,
      phoneEnabled,
      emailEnabled,
      passwordEnabled,
      otpEnabled,
      oauthEnabled,
      allowedOAuthProviders,
      allowSelfSignup,
      twoFactorPolicy,
      twoStepMethods: twoFactorPolicy === 'DISABLED' ? [] : twoStepMethods,
      phoneOtpEnabled,
      emailOtpEnabled,
      emailPasswordEnabled,
      phonePasswordEnabled,
    };
  }

  async assertPhoneOtpAllowed(rawAppId?: string | null): Promise<EffectiveAppAuthPolicy> {
    const policy = await this.getEffectivePolicy(rawAppId);
    if (!policy.phoneEnabled) {
      throw new ForbiddenException(`Phone authentication is disabled for app "${policy.appId}".`);
    }
    if (!policy.otpEnabled || !policy.phoneOtpEnabled) {
      throw new ForbiddenException(`Phone OTP login is disabled for app "${policy.appId}".`);
    }
    return policy;
  }

  async assertEmailOtpAllowed(rawAppId?: string | null): Promise<EffectiveAppAuthPolicy> {
    const policy = await this.getEffectivePolicy(rawAppId);
    if (!policy.emailEnabled) {
      throw new ForbiddenException(`Email authentication is disabled for app "${policy.appId}".`);
    }
    if (!policy.otpEnabled || !policy.emailOtpEnabled) {
      throw new ForbiddenException(`Email OTP login is disabled for app "${policy.appId}".`);
    }
    return policy;
  }

  async assertPasswordAuthAllowed(
    rawAppId: string | null | undefined,
    identifierType: 'email' | 'phone' | 'any' = 'any',
  ): Promise<EffectiveAppAuthPolicy> {
    const policy = await this.getEffectivePolicy(rawAppId);
    if (!policy.passwordEnabled) {
      throw new ForbiddenException(
        `Password authentication is disabled for app "${policy.appId}".`,
      );
    }
    if (identifierType === 'email' && !policy.emailEnabled) {
      throw new ForbiddenException(`Email authentication is disabled for app "${policy.appId}".`);
    }
    if (identifierType === 'phone' && !policy.phoneEnabled) {
      throw new ForbiddenException(`Phone authentication is disabled for app "${policy.appId}".`);
    }
    if (identifierType === 'any' && !policy.emailEnabled && !policy.phoneEnabled) {
      throw new ForbiddenException(
        `Identifier password login is disabled for app "${policy.appId}".`,
      );
    }
    return policy;
  }

  async assertOAuthAllowed(
    rawAppId: string | null | undefined,
    providerSlug: string,
  ): Promise<EffectiveAppAuthPolicy> {
    const policy = await this.getEffectivePolicy(rawAppId);
    if (!policy.oauthEnabled) {
      throw new ForbiddenException(`OAuth / social login is disabled for app "${policy.appId}".`);
    }
    const slug = providerSlug.trim().toLowerCase();
    if (policy.allowedOAuthProviders.length > 0 && !policy.allowedOAuthProviders.includes(slug)) {
      throw new ForbiddenException(
        `OAuth provider "${slug}" is not enabled for app "${policy.appId}".`,
      );
    }
    return policy;
  }

  async assertSelfSignupAllowed(rawAppId?: string | null): Promise<EffectiveAppAuthPolicy> {
    const policy = await this.getEffectivePolicy(rawAppId);
    if (!policy.allowSelfSignup) {
      throw new ForbiddenException(`Self-registration is disabled for app "${policy.appId}".`);
    }
    return policy;
  }

  async assertTwoStepMethodAllowed(
    rawAppId: string | null | undefined,
    method: TwoStepMethodType,
  ): Promise<EffectiveAppAuthPolicy> {
    const policy = await this.getEffectivePolicy(rawAppId);
    if (policy.twoFactorPolicy === 'DISABLED') {
      throw new ForbiddenException(
        `Two-factor authentication is disabled for app "${policy.appId}".`,
      );
    }
    if (!policy.twoStepMethods.includes(method)) {
      throw new ForbiddenException(
        `Two-step method "${method}" is not enabled for app "${policy.appId}".`,
      );
    }
    return policy;
  }
}
