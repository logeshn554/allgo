import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { OrderStatus } from '@org/constants';
import {
  OrderActionBar,
  OrderCard,
  OrderDetailHeader,
  OrderItemsList,
  useToast,
} from '@org/ui-mobile';

const INITIAL_ORDER = {
  id: 'ord-1042',
  orderNumber: '1042',
  orderType: 'food' as const,
  status: 'confirmed' as OrderStatus,
  paymentStatus: 'captured' as const,
  customerId: 'cust-1',
  merchantAccountId: 'merch-1',
  storeId: 'store-1',
  subtotal: '500',
  deliveryFee: '20',
  taxAmount: '20',
  discountAmount: '0',
  totalAmount: '540',
  currency: 'INR',
  createdAt: new Date().toISOString(),
};

const ORDER_ITEMS = [
  { id: 'item-1', name: 'Masala Dosa', quantity: 2, unitPrice: 180 },
  { id: 'item-2', name: 'Filter Coffee', quantity: 2, unitPrice: 90 },
];

export default function MerchantOrdersScreen() {
  const { showToast } = useToast();
  const [order, setOrder] = useState(INITIAL_ORDER);

  const handleTransition = (nextStatus: OrderStatus) => {
    setOrder((prev) => ({ ...prev, status: nextStatus }));
    showToast({
      title: 'Order Updated',
      description: `Order #${order.orderNumber} moved to ${nextStatus}`,
      tone: 'success',
    });
  };

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <OrderDetailHeader order={order} />
      <OrderItemsList items={ORDER_ITEMS} currency={order.currency} />
      <OrderActionBar status={order.status} onTransition={handleTransition} />

      <View className="gap-2 pt-2">
        <OrderCard order={order} />
      </View>
    </ScrollView>
  );
}
