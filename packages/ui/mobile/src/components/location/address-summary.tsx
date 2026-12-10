import { Text, View } from 'react-native';

export interface AddressSummaryProps {
  label: string;
  addressLine1: string;
  city?: string;
}

export function AddressSummary({ label, addressLine1, city }: AddressSummaryProps) {
  return (
    <View className="border-border gap-0.5 rounded-3xl border bg-surface shadow-sm p-3.5">
      <Text className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</Text>
      <Text className="text-sm text-foreground">{addressLine1}</Text>
      {city ? <Text className="text-xs text-muted">{city}</Text> : null}
    </View>
  );
}
