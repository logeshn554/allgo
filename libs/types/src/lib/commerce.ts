import type { CurrencyCode, ID, ISODateString } from './common';
import type { UserRole } from './auth';

export type ServiceVertical = 'FOOD' | 'INSTANT_GROCERY' | 'PARCEL_DELIVERY' | 'RIDE_HAILING';

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface PriceItemBreakdown {
  productId: ID;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  taxCents: number;
}

export interface OrderPriceCalculation {
  itemsSubtotalCents: number;
  taxAmountCents: number;
  deliveryFeeCents: number;
  packagingFeeCents: number;
  platformFeeCents: number;
  discountCents: number;
  finalTotalCents: number;
  itemBreakdowns: PriceItemBreakdown[];
}

export interface SplitTransferInstruction {
  account: string;
  amountCents: number;
  currency: CurrencyCode;
  notes: Record<string, string>;
  onHold?: boolean;
}

export interface MarketplaceFundSplitResult {
  orderId: ID;
  grossAmountCents: number;
  platformTakeCents: number;
  merchantPayoutCents: number;
  driverPayoutCents: number;
  transfers: SplitTransferInstruction[];
  calculatedAt: ISODateString;
}

export interface UserSummary {
  id: ID;
  email: string;
  name: string;
  phone: string | null;
  role: UserRole;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface MerchantSummary {
  id: ID;
  ownerId: ID;
  name: string;
  address: string;
  isOpen: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface ProductSummary {
  id: ID;
  merchantId: ID;
  name: string;
  description: string | null;
  priceCents: number;
  isAvailable: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface OrderItemSummary {
  id: ID;
  orderId: ID;
  productId: ID;
  quantity: number;
  unitPriceCents: number;
}

export interface OrderSummary {
  id: ID;
  customerId: ID;
  merchantId: ID;
  driverId: ID | null;
  status: OrderStatus;
  totalCents: number;
  deliveryAddress: string;
  items?: OrderItemSummary[];
  createdAt: ISODateString;
  updatedAt: ISODateString;
}
