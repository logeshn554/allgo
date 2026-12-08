import { View } from 'react-native';
import { AppEmptyState } from '../app-empty-state';
import { SkeletonCard } from '../primitives/skeleton';
import { NotificationItem, type NotificationItemData } from './notification-item';

export interface NotificationListProps {
  items: NotificationItemData[];
  isLoading?: boolean;
  onPressItem?: (id: string) => void;
}

export function NotificationList({
  items,
  isLoading = false,
  onPressItem,
}: NotificationListProps) {
  if (isLoading) {
    return (
      <View className="gap-2">
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <AppEmptyState
        title="No notifications"
        description="You are all caught up."
      />
    );
  }

  return (
    <View className="gap-2">
      {items.map((item) => (
        <NotificationItem key={item.id} item={item} onPress={onPressItem} />
      ))}
    </View>
  );
}
