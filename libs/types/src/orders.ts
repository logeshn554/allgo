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
