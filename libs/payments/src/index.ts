import { createHmac, timingSafeEqual } from 'node:crypto';
import { DEFAULT_CURRENCY } from '@org/constants';
import { roundMoney } from '@org/utils';

export interface PaymentIntentInput {
  amount: number;
  currency?: string;
  referenceId: string;
  idempotencyKey: string;
  customerUserId: string;
  metadata?: Record<string, string>;
}

export interface PaymentIntentResult {
  provider: string;
  providerTransactionId: string;
  status: 'authorized' | 'captured' | 'pending' | 'failed';
  amount: number;
  currency: string;
}

export interface CommissionBreakdown {
  grossAmount: number;
  platformCommissionRate: number;
  platformCommission: number;
  netPayableAmount: number;
}

export function calculateCommissionBreakdown(
  grossAmount: number,
  commissionRatePercent: number,
): CommissionBreakdown {
  const safeGross = Math.max(0, grossAmount);
  const safeRate = Math.min(100, Math.max(0, commissionRatePercent));
  const platformCommission = roundMoney((safeGross * safeRate) / 100);
  const netPayableAmount = roundMoney(safeGross - platformCommission);
  return {
    grossAmount: roundMoney(safeGross),
    platformCommissionRate: safeRate,
    platformCommission,
    netPayableAmount,
  };
}

export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string,
): boolean {
  if (!payload || !signature || !secret) {
    return false;
  }
  const expected = createHmac('sha256', secret).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, actualBuf);
}

export class UnsupportedPaymentProviderError extends Error {
  readonly provider: string;

  constructor(provider: string) {
    super(
      `Payment provider "${provider}" is not supported: no live gateway integration is configured`,
    );
    this.name = 'UnsupportedPaymentProviderError';
    this.provider = provider;
  }
}

export async function createMockOrProviderPaymentIntent(
  provider: 'mock' | 'stripe' | 'razorpay',
  input: PaymentIntentInput,
): Promise<PaymentIntentResult> {
  if (input.amount < 0) {
    throw new Error('Payment amount cannot be negative');
  }
  if (provider !== 'mock') {
    throw new UnsupportedPaymentProviderError(provider);
  }
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('Mock payment provider cannot be used in production');
  }
  return {
    provider,
    providerTransactionId: `${provider}_${input.referenceId}_${input.idempotencyKey.slice(0, 12)}`,
    status: 'captured',
    amount: roundMoney(input.amount),
    currency: input.currency ?? DEFAULT_CURRENCY,
  };
}
