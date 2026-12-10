import { Text, View } from 'react-native';

export interface KpiItem {
  id: string;
  label: string;
  value: string;
}

export interface KpiGridProps {
  items: KpiItem[];
}

const ACCENT_DOTS = ['bg-accent', 'bg-warning', 'bg-success', 'bg-accent'] as const;

export function KpiGrid({ items }: KpiGridProps) {
  return (
    <View className="flex-row flex-wrap gap-3">
      {items.map((item, idx) => (
        <View
          key={item.id}
          className="min-w-[46%] flex-1 gap-1.5 rounded-3xl border border-border bg-surface p-4 shadow-sm"
        >
          <View className="flex-row items-center gap-1.5">
            <View className={`h-2 w-2 rounded-full ${ACCENT_DOTS[idx % ACCENT_DOTS.length]}`} />
            <Text className="text-[11px] font-semibold tracking-wider text-muted uppercase" numberOfLines={1}>
              {item.label}
            </Text>
          </View>
          <Text className="text-xl font-extrabold text-foreground" numberOfLines={1}>
            {item.value}
          </Text>
        </View>
      ))}
    </View>
  );
}
