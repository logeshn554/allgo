import { Text, View } from 'react-native';

export interface KpiItem {
  id: string;
  label: string;
  value: string;
}

export interface KpiGridProps {
  items: KpiItem[];
}

export function KpiGrid({ items }: KpiGridProps) {
  return (
    <View className="flex-row flex-wrap gap-3">
      {items.map((item) => (
        <View
          key={item.id}
          className="border-divider min-w-[46%] flex-1 gap-1 rounded-2xl border bg-surface p-4"
        >
          <Text className="text-xs text-muted">{item.label}</Text>
          <Text className="text-lg font-bold text-foreground">{item.value}</Text>
        </View>
      ))}
    </View>
  );
}
