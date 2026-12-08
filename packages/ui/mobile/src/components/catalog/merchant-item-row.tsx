import { Switch, Text, View } from 'react-native';
import { MoneyText } from '../primitives/money-text';

export interface MerchantItemRowProps {
  id: string;
  name: string;
  price: number | string;
  stock: number;
  isAvailable: boolean;
  onToggleAvailability: (id: string, next: boolean) => void;
}

export function MerchantItemRow({
  id,
  name,
  price,
  stock,
  isAvailable,
  onToggleAvailability,
}: MerchantItemRowProps) {
  return (
    <View className="border-divider flex-row items-center justify-between gap-3 rounded-2xl border bg-surface p-3.5">
      <View className="flex-1 gap-0.5">
        <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
          {name}
        </Text>
        <View className="flex-row items-center gap-2">
          <MoneyText amount={price} className="text-xs font-medium text-muted" />
          <Text className="text-xs text-muted">• Stock: {stock}</Text>
        </View>
      </View>
      <Switch
        value={isAvailable}
        onValueChange={(next) => onToggleAvailability(id, next)}
        accessibilityLabel={`Toggle availability for ${name}`}
      />
    </View>
  );
}
