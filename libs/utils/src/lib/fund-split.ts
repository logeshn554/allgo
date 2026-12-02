import { DEFAULT_CURRENCY } from '@org/constants';
import type {
  CurrencyCode,
  MarketplaceFundSplitResult,
  SplitTransferInstruction,
} from '@org/types';

export interface OrderFundSplitRequest {
  orderId: string;
  grossAmountCents: number;
  merchantSubAccountId: string;
  driverSubAccountId?: string;
  packagingFeeCents?: number;
  deliveryFeeCents?: number;
  merchantCommissionPercent?: number;
  driverCommissionPercent?: number;
  currency?: CurrencyCode;
}

export function calculateMarketplaceFundSplit(
  req: OrderFundSplitRequest,
): MarketplaceFundSplitResult {
  const commPercent = req.merchantCommissionPercent ?? 15;
  const packaging = req.packagingFeeCents ?? 0;
  const delivery = req.deliveryFeeCents ?? 0;
  const currency = req.currency ?? DEFAULT_CURRENCY;

  const productGross = Math.max(0, req.grossAmountCents - delivery - packaging);
  const merchantPlatformCut = Math.round((productGross * commPercent) / 100);
  const merchantPayout = Math.max(0, productGross - merchantPlatformCut + packaging);

  const driverPercent = req.driverCommissionPercent ?? 80;
  const driverPayout = req.driverSubAccountId ? Math.round((delivery * driverPercent) / 100) : 0;

  const driverPlatformCut = delivery - driverPayout;
  const platformTake = merchantPlatformCut + driverPlatformCut;

  const transfers: SplitTransferInstruction[] = [];

  if (req.merchantSubAccountId && merchantPayout > 0) {
    transfers.push({
      account: req.merchantSubAccountId,
      amountCents: merchantPayout,
      currency,
      notes: {
        order_id: req.orderId,
        recipient_type: 'MERCHANT',
        commission_deducted: String(merchantPlatformCut),
      },
      onHold: false,
    });
  }

  if (req.driverSubAccountId && driverPayout > 0) {
    transfers.push({
      account: req.driverSubAccountId,
      amountCents: driverPayout,
      currency,
      notes: {
        order_id: req.orderId,
        recipient_type: 'DRIVER',
        delivery_share: String(driverPayout),
      },
      onHold: false,
    });
  }

  return {
    orderId: req.orderId,
    grossAmountCents: req.grossAmountCents,
    platformTakeCents: platformTake,
    merchantPayoutCents: merchantPayout,
    driverPayoutCents: driverPayout,
    transfers,
    calculatedAt: new Date().toISOString(),
  };
}
