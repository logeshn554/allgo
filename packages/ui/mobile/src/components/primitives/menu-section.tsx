import { Text, View } from 'react-native';
import { Divider } from './divider';
import { ListRow, type ListRowProps } from './list-row';

export interface MenuSectionProps {
  title?: string;
  items: ListRowProps[];
}

export function MenuSection({ title, items }: MenuSectionProps) {
  return (
    <View className="gap-2">
      {title ? (
        <Text className="px-1.5 text-xs font-bold tracking-wider text-muted uppercase">
          {title}
        </Text>
      ) : null}
      <View className="overflow-hidden rounded-3xl border border-border bg-surface shadow-sm">
        {items.map((item, idx) => (
          <View key={item.title}>
            <ListRow {...item} />
            {idx < items.length - 1 ? <Divider /> : null}
          </View>
        ))}
      </View>
    </View>
  );
}
