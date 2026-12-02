import { describe, expect, it } from 'vitest';
import {
  canTransitionOrderStatus,
  ERROR_CODES,
  isAdminRole,
  ORDER_STATUSES,
  ROLES,
} from '../index';

describe('@org/constants', () => {
  it('identifies admin role correctly', () => {
    expect(isAdminRole(ROLES.ADMIN)).toBe(true);
    expect(isAdminRole(ROLES.CUSTOMER)).toBe(false);
  });

  it('enforces valid order status transitions', () => {
    expect(canTransitionOrderStatus(ORDER_STATUSES.PENDING, ORDER_STATUSES.CONFIRMED)).toBe(true);
    expect(canTransitionOrderStatus(ORDER_STATUSES.DELIVERED, ORDER_STATUSES.CANCELLED)).toBe(
      false,
    );
    expect(canTransitionOrderStatus(ORDER_STATUSES.CANCELLED, ORDER_STATUSES.PENDING)).toBe(false);
  });

  it('exposes standard error codes', () => {
    expect(ERROR_CODES.VALIDATION_ERROR).toBe('VALIDATION_ERROR');
    expect(ERROR_CODES.CONFLICT).toBe('CONFLICT');
  });
});
