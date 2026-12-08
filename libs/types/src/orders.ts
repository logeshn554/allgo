import type { OrderStatus, OrderType, PaymentStatus } from '@org/constants';

export interface OrderSummary {
  id: string;
  orderNumber: string;
  orderType: OrderType;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  customerId: string;
  merchantAccountId: string;
  storeId: string;
  subtotal: string;
  deliveryFee: string;
  taxAmount: string;
  discountAmount: string;
  totalAmount: string;
  currency: string;
  createdAt: string;
}

export interface CartItemSummary {
  id: string;
  cartId: string;
  catalogItemId: string;
  variantId: string | null;
  quantity: number;
  unitPrice: string;
  notes: string | null;
  itemName?: string;
}

export interface RefundSummary {
  id: string;
  orderId: string;
  orderPaymentId: string | null;
  amount: string;
  reason: string;
  status: string;
  processedByUserId: string | null;
  createdAt: string;
}

export interface CustomerReviewSummary {
  id: string;
  customerId: string;
  storeId: string | null;
  orderId: string | null;
  rating: number;
  comment: string | null;
  createdAt: string;
}
