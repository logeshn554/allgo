import { View } from 'react-native';
import { ORDER_STATUSES, type OrderStatus } from '@org/constants';
import { Button } from 'heroui-native/button';

export interface OrderActionBarProps {
  status: OrderStatus;
  onTransition: (nextStatus: OrderStatus) => void;
  isUpdating?: boolean;
}

export function OrderActionBar({ status, onTransition, isUpdating = false }: OrderActionBarProps) {
  if (status === ORDER_STATUSES.CONFIRMED) {
    return (
      <View className="flex-row gap-2">
        <Button
          size="sm"
          variant="danger"
          isDisabled={isUpdating}
          onPress={() => onTransition(ORDER_STATUSES.CANCELLED)}
        >
          Reject
        </Button>
        <Button
          size="sm"
          isDisabled={isUpdating}
          onPress={() => onTransition(ORDER_STATUSES.MERCHANT_ACCEPTED)}
          className="flex-1"
        >
          Accept Order
        </Button>
      </View>
    );
  }

  if (status === ORDER_STATUSES.MERCHANT_ACCEPTED) {
    return (
      <Button
        size="sm"
        isDisabled={isUpdating}
        onPress={() => onTransition(ORDER_STATUSES.PREPARING)}
      >
        Start Preparing
      </Button>
    );
  }

  if (status === ORDER_STATUSES.PREPARING) {
    return (
      <Button
        size="sm"
        isDisabled={isUpdating}
        onPress={() => onTransition(ORDER_STATUSES.READY_FOR_PICKUP)}
      >
        Mark Ready for Pickup
      </Button>
    );
  }

  return null;
}
