import type { ID, ISODateString } from './common';

export type UserRole = 'CUSTOMER' | 'MERCHANT' | 'DRIVER' | 'ADMIN';

export interface AuthUser {
  id: ID;
  email: string;
  name: string;
  phone: string | null;
  role: UserRole;
  createdAt: ISODateString;
}

export interface JwtPayload {
  sub: ID;
  email: string;
  role: UserRole;
  sessionId?: ID;
  iat?: number;
  exp?: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export type AppId = 'customer' | 'merchant' | 'driver' | 'admin' | 'default';

export interface EffectiveAppAuthPolicy {
  appId: string;
  phoneEnabled: boolean;
  emailEnabled: boolean;
  passwordEnabled: boolean;
  otpEnabled: boolean;
  oauthEnabled: boolean;
  allowedOAuthProviders: string[];
  allowSelfSignup: boolean;
  twoFactorPolicy: 'DISABLED' | 'OPTIONAL' | 'REQUIRED_FOR_ADMINS' | 'REQUIRED_FOR_ALL';
  twoStepMethods: Array<'totp' | 'phone_otp' | 'email_otp'>;
  phoneOtpEnabled: boolean;
  emailOtpEnabled: boolean;
  emailPasswordEnabled: boolean;
}
