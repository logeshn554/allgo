import { ROLES } from '@org/constants';
import { describe, expect, it } from 'vitest';
import {
  createOrderSchema,
  createProductSchema,
  extractAppAuthEnvOverride,
  paginationQuerySchema,
  registerSchema,
} from '../index';

describe('@org/validation', () => {
  it('normalizes email and applies default role on registerSchema', () => {
    const parsed = registerSchema.parse({
      email: '  Alice@Example.com ',
      password: 'strong-password-1',
      name: 'Alice',
    });

    expect(parsed.email).toBe('alice@example.com');
    expect(parsed.role).toBe(ROLES.CUSTOMER);
  });

  it('prevents self-registering as ADMIN', () => {
    expect(() =>
      registerSchema.parse({
        email: 'admin@example.com',
        password: 'strong-password-1',
        name: 'Root',
        role: ROLES.ADMIN,
      }),
    ).toThrow();
  });

  it('rejects negative priceCents in createProductSchema', () => {
    expect(() =>
      createProductSchema.parse({
        merchantId: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Burger',
        priceCents: -10,
      }),
    ).toThrow();
  });

  it('requires at least one item in createOrderSchema', () => {
    expect(() =>
      createOrderSchema.parse({
        merchantId: '550e8400-e29b-41d4-a716-446655440000',
        deliveryAddress: '123 Main Street',
        items: [],
      }),
    ).toThrow();
  });

  it('coerces and clamps paginationQuerySchema defaults', () => {
    const parsed = paginationQuerySchema.parse({ page: '2', limit: '25' });
    expect(parsed).toEqual({ page: 2, limit: 25, sortOrder: 'desc' });
    expect(() => paginationQuerySchema.parse({ limit: 500 })).toThrow();
  });

  it('extracts per-app auth env overrides with precedence over global defaults', () => {
    const override = extractAppAuthEnvOverride('customer', {
      AUTH_EMAIL_ENABLED: 'true',
      AUTH_APP_CUSTOMER_CHANNELS: 'phone',
      AUTH_APP_CUSTOMER_MODES: 'otp',
      AUTH_APP_CUSTOMER_TWO_FACTOR_POLICY: 'DISABLED',
    });

    expect(override.phoneEnabled).toBe(true);
    expect(override.emailEnabled).toBe(false);
    expect(override.otpEnabled).toBe(true);
    expect(override.passwordEnabled).toBe(false);
    expect(override.twoFactorPolicy).toBe('DISABLED');
  });
});
