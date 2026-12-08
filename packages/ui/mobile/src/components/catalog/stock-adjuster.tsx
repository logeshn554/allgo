import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from 'heroui-native/button';

export interface StockAdjusterProps {
  itemName: string;
  currentStock: number;
  onAdjust: (delta: number, reason: string) => void;
  isSubmitting?: boolean;
}

export function StockAdjuster({
  itemName,
  currentStock,
  onAdjust,
  isSubmitting = false,
}: StockAdjusterProps) {
  const [delta, setDelta] = useState(1);
  const [reason, setReason] = useState('Restock');

  return (
    <View className="border-divider gap-3 rounded-2xl border bg-surface p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-semibold text-foreground">{itemName}</Text>
        <Text className="text-xs text-muted">On hand: {currentStock}</Text>
      </View>
      <View className="flex-row items-center gap-2">
        <Button size="sm" variant="tertiary" onPress={() => setDelta((d) => d - 1)}>
          -1
        </Button>
        <Text className="min-w-12 text-center text-sm font-semibold text-foreground">
          {delta > 0 ? `+${delta}` : delta}
        </Text>
        <Button size="sm" variant="tertiary" onPress={() => setDelta((d) => d + 1)}>
          +1
        </Button>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="Reason"
          className="border-divider min-h-10 flex-1 rounded-xl border bg-background px-3 text-xs text-foreground"
        />
      </View>
      <Button
        size="sm"
        isDisabled={isSubmitting || delta === 0}
        onPress={() => onAdjust(delta, reason)}
      >
        Apply Adjustment
      </Button>
    </View>
  );
}
