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
  const isLowStock = stock <= 5;

  return (
    <View className="flex-row items-center justify-between gap-3 rounded-3xl border border-border bg-surface p-4 shadow-sm">
      <View className="flex-1 gap-1.5">
        <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
          {name}
        </Text>
        <View className="flex-row flex-wrap items-center gap-2">
          <MoneyText amount={price} className="text-sm font-extrabold text-accent" />
          <View
            className={
              isLowStock
                ? 'rounded-full bg-warning/15 px-2.5 py-0.5'
                : 'rounded-full bg-background px-2.5 py-0.5'
            }
          >
            <Text
              className={
                isLowStock
                  ? 'text-[11px] font-semibold text-warning'
                  : 'text-[11px] font-medium text-muted'
              }
            >
              Stock: {stock}
            </Text>
          </View>
        </View>
      </View>
      <Switch
        value={isAvailable}
        onValueChange={(next) => onToggleAvailability(id, next)}
        trackColor={{ false: '#E8E3FA', true: '#5B33F6' }}
        thumbColor="#FFFFFF"
        accessibilityLabel={`Toggle availability for ${name}`}
      />
    </View>
  );
}
