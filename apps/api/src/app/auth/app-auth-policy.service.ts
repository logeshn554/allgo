import { Injectable } from '@nestjs/common';
import { normalizeAppId } from '@org/constants';
import { PrismaService } from '@org/database';
import type { EffectiveAppAuthPolicy } from '@org/types';
import {
  extractAppAuthEnvOverride,
  type TwoFactorPolicy,
  type TwoStepMethodType,
} from '@org/validation';

const DEFAULT_GLOBAL_SETTINGS = {
  phoneOtpEnabled: true,
  emailOtpEnabled: true,
  emailPasswordEnabled: true,
  oauthEnabled: true,
  allowSelfSignup: true,
  twoFactorPolicy: 'OPTIONAL' as TwoFactorPolicy,
};

@Injectable()
export class AppAuthPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  async getEffectivePolicy(
    rawAppId?: string | null,
    envSource: Record<string, string | undefined> = process.env,
  ): Promise<EffectiveAppAuthPolicy> {
    const appId = normalizeAppId(rawAppId);

    const [globalRow, appRow] = await Promise.all([
      this.prisma.authSettings.findUnique({ where: { id: 'global' } }).catch(() => null),
      appId !== 'default'
        ? this.prisma.appAuthSettings.findUnique({ where: { appId } }).catch(() => null)
        : Promise.resolve(null),
    ]);

    const globalSettings = globalRow ?? DEFAULT_GLOBAL_SETTINGS;

    let phoneEnabled = globalSettings.phoneOtpEnabled;
    let emailEnabled = globalSettings.emailPasswordEnabled || globalSettings.emailOtpEnabled;
    let passwordEnabled = globalSettings.emailPasswordEnabled;
    let otpEnabled = globalSettings.phoneOtpEnabled || globalSettings.emailOtpEnabled;
    let oauthEnabled = globalSettings.oauthEnabled;
    let allowedOAuthProviders = ['google'];
    let allowSelfSignup = globalSettings.allowSelfSignup;
    let twoFactorPolicy: TwoFactorPolicy = globalSettings.twoFactorPolicy;
    let twoStepMethods: TwoStepMethodType[] = ['totp', 'phone_otp', 'email_otp'];

    if (appRow) {
      phoneEnabled = appRow.phoneEnabled;
      emailEnabled = appRow.emailEnabled;
      passwordEnabled = appRow.passwordEnabled;
      otpEnabled = appRow.otpEnabled;
      oauthEnabled = appRow.oauthEnabled;
      allowedOAuthProviders = appRow.allowedOAuthProviders;
      allowSelfSignup = appRow.allowSelfSignup;
      twoFactorPolicy = appRow.twoFactorPolicy;
      twoStepMethods = appRow.twoStepMethods.filter(
        (m): m is TwoStepMethodType => m === 'totp' || m === 'phone_otp' || m === 'email_otp',
      );
    }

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

    const phoneOtpEnabled = phoneEnabled && otpEnabled;
    const emailOtpEnabled = emailEnabled && otpEnabled;
    const emailPasswordEnabled = emailEnabled && passwordEnabled;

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
      twoStepMethods,
      phoneOtpEnabled,
      emailOtpEnabled,
      emailPasswordEnabled,
    };
  }
}
