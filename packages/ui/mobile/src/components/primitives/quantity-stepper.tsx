import { Pressable, Text, View } from 'react-native';

export interface QuantityStepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
}

export function QuantityStepper({
  value,
  min = 0,
  max = 99,
  onChange,
}: QuantityStepperProps) {
  return (
    <View className="border-divider flex-row items-center rounded-xl border bg-surface">
      <Pressable
        onPress={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        accessibilityRole="button"
        accessibilityLabel="Decrease quantity"
        className="min-h-11 min-w-11 items-center justify-center"
      >
        <Text className="text-base font-semibold text-foreground">-</Text>
      </Pressable>
      <Text className="min-w-8 text-center text-sm font-semibold text-foreground">{value}</Text>
      <Pressable
        onPress={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        accessibilityRole="button"
        accessibilityLabel="Increase quantity"
        className="min-h-11 min-w-11 items-center justify-center"
      >
        <Text className="text-base font-semibold text-foreground">+</Text>
      </Pressable>
    </View>
  );
}
