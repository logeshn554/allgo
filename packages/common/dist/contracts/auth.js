import { z } from 'zod';
export const AppIdSchema = z.enum(['customer', 'merchant', 'partner', 'hub', 'admin', 'default']);
export const CANONICAL_APP_IDS = ['customer', 'merchant', 'partner', 'hub', 'admin'];
export const TwoFactorPolicySchema = z.enum([
    'DISABLED',
    'OPTIONAL',
    'REQUIRED_FOR_ADMINS',
    'REQUIRED_FOR_ALL',
]);
export const TwoStepMethodSchema = z.enum(['totp', 'phone_otp', 'email_otp', 'backup_code']);
export function normalizeAppId(raw) {
    const cleaned = (raw || '').trim().toLowerCase();
    if (!cleaned)
        return 'default';
    if (cleaned === 'customer-web' || cleaned === 'customer_mobile')
        return 'customer';
    if (cleaned === 'merchant-web' || cleaned === 'merchant_mobile')
        return 'merchant';
    if (cleaned === 'partner-web' || cleaned === 'partner_mobile')
        return 'partner';
    if (cleaned === 'hub-web' || cleaned === 'hub_mobile')
        return 'hub';
    if (cleaned === 'admin-web')
        return 'admin';
    return cleaned;
}
//# sourceMappingURL=auth.js.map