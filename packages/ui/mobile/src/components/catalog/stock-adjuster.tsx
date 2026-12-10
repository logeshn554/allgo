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
    <View className="gap-3.5 rounded-3xl border border-border bg-surface p-4 shadow-sm">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-sm font-bold text-foreground" numberOfLines={1}>
          {itemName}
        </Text>
        <View className="rounded-full bg-accent/10 px-2.5 py-0.5">
          <Text className="text-xs font-semibold text-accent">On hand: {currentStock}</Text>
        </View>
      </View>

      <View className="flex-row items-center gap-2">
        <Button
          size="sm"
          variant="tertiary"
          className="rounded-full"
          onPress={() => setDelta((d) => d - 1)}
        >
          -1
        </Button>
        <Text className="min-w-12 text-center text-sm font-extrabold text-foreground">
          {delta > 0 ? `+${delta}` : delta}
        </Text>
        <Button
          size="sm"
          variant="tertiary"
          className="rounded-full"
          onPress={() => setDelta((d) => d + 1)}
        >
          +1
        </Button>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="Reason"
          className="min-h-10 flex-1 rounded-full border border-border bg-background px-3.5 text-xs text-foreground"
        />
      </View>

      <Button
        size="sm"
        className="rounded-full"
        isDisabled={isSubmitting || delta === 0}
        onPress={() => onAdjust(delta, reason)}
      >
        {isSubmitting ? 'Updating Stock...' : 'Apply Adjustment'}
      </Button>
    </View>
  );
}
