import { Text, View } from 'react-native';
import { Divider } from './divider';
import { ListRow, type ListRowProps } from './list-row';

export interface MenuSectionProps {
  title?: string;
  items: ListRowProps[];
}

export function MenuSection({ title, items }: MenuSectionProps) {
  return (
    <View className="gap-1.5">
      {title ? (
        <Text className="px-1 text-xs font-semibold tracking-wide text-muted uppercase">
          {title}
        </Text>
      ) : null}
      <View className="border-divider overflow-hidden rounded-2xl border bg-surface">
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
