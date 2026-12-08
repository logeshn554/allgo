import { Pressable, Text, View } from 'react-native';

export interface NotificationItemData {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationItemProps {
  item: NotificationItemData;
  onPress?: (id: string) => void;
}

export function NotificationItem({ item, onPress }: NotificationItemProps) {
  return (
    <Pressable
      onPress={() => onPress?.(item.id)}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      className={`border-divider min-h-11 gap-1 rounded-2xl border p-3.5 ${
        item.isRead ? 'bg-surface' : 'border-accent/40 bg-accent/10'
      }`}
    >
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-sm font-semibold text-foreground">{item.title}</Text>
        {!item.isRead ? <View className="h-2 w-2 rounded-full bg-accent" /> : null}
      </View>
      <Text className="text-xs text-muted">{item.body}</Text>
    </Pressable>
  );
}
