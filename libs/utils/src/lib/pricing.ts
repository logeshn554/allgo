import type { OrderPriceCalculation, PriceItemBreakdown } from '@org/types';

export interface AuthoritativeProductPrice {
  id: string;
  name: string;
  priceCents: number;
  taxRatePercent?: number;
  isAvailable: boolean;
}

export interface PricedOrderItemInput {
  productId: string;
  quantity: number;
}

export function calculateOrderPricing(params: {
  items: PricedOrderItemInput[];
  products: Map<string, AuthoritativeProductPrice>;
  deliveryFeeCents?: number;
  packagingFeeCents?: number;
  platformFeeCents?: number;
  discountCents?: number;
}): OrderPriceCalculation {
  const {
    items,
    products,
    deliveryFeeCents = 0,
    packagingFeeCents = 0,
    platformFeeCents = 0,
    discountCents = 0,
  } = params;

  if (items.length === 0) {
    throw new Error('ORDER_EMPTY: Cannot calculate order total with empty item list');
  }

  let itemsSubtotalCents = 0;
  let taxAmountCents = 0;
  const itemBreakdowns: PriceItemBreakdown[] = [];

  for (const item of items) {
    if (item.quantity <= 0 || !Number.isInteger(item.quantity)) {
      throw new Error(`INVALID_QUANTITY: Quantity must be a positive integer`);
    }

    const product = products.get(item.productId);
    if (!product) {
      throw new Error(`ITEM_NOT_FOUND: Product ${item.productId} not found`);
    }
    if (!product.isAvailable) {
      throw new Error(`ITEM_UNAVAILABLE: Product ${product.name} is unavailable`);
    }

    const lineTotalCents = product.priceCents * item.quantity;
    const taxRate = product.taxRatePercent ?? 0;
    const taxCents = Math.round((lineTotalCents * taxRate) / 100);

    itemsSubtotalCents += lineTotalCents;
    taxAmountCents += taxCents;

    itemBreakdowns.push({
      productId: product.id,
      unitPriceCents: product.priceCents,
      quantity: item.quantity,
      lineTotalCents,
      taxCents,
    });
  }

  const grossTotalCents =
    itemsSubtotalCents + taxAmountCents + deliveryFeeCents + packagingFeeCents + platformFeeCents;
  const finalTotalCents = Math.max(0, grossTotalCents - discountCents);

  return {
    itemsSubtotalCents,
    taxAmountCents,
    deliveryFeeCents,
    packagingFeeCents,
    platformFeeCents,
    discountCents,
    finalTotalCents,
    itemBreakdowns,
  };
}
