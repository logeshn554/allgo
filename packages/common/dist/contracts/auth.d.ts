import { z } from 'zod';
export declare const AppIdSchema: z.ZodEnum<{
    default: "default";
    customer: "customer";
    merchant: "merchant";
    partner: "partner";
    hub: "hub";
    admin: "admin";
}>;
export type AppId = z.infer<typeof AppIdSchema>;
export declare const CANONICAL_APP_IDS: readonly ["customer", "merchant", "partner", "hub", "admin"];
export declare const TwoFactorPolicySchema: z.ZodEnum<{
    DISABLED: "DISABLED";
    OPTIONAL: "OPTIONAL";
    REQUIRED_FOR_ADMINS: "REQUIRED_FOR_ADMINS";
    REQUIRED_FOR_ALL: "REQUIRED_FOR_ALL";
}>;
export type TwoFactorPolicyType = z.infer<typeof TwoFactorPolicySchema>;
export declare const TwoStepMethodSchema: z.ZodEnum<{
    totp: "totp";
    phone_otp: "phone_otp";
    email_otp: "email_otp";
    backup_code: "backup_code";
}>;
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
export declare function normalizeAppId(raw?: string | null): string;
//# sourceMappingURL=auth.d.ts.map