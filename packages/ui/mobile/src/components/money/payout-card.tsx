import { Text, View } from 'react-native';
import { Button } from 'heroui-native/button';
import { MoneyText } from '../primitives/money-text';

export interface PayoutCardProps {
  availableBalance: number | string;
  currency?: string;
  onRequestPayout: () => void;
  isRequesting?: boolean;
}

export function PayoutCard({
  availableBalance,
  currency,
  onRequestPayout,
  isRequesting = false,
}: PayoutCardProps) {
  return (
    <View className="gap-4 rounded-3xl border border-accent/20 bg-surface p-5 shadow-sm">
      <View className="flex-row items-center justify-between">
        <View className="gap-1">
          <Text className="text-xs font-semibold tracking-wider text-muted uppercase">
            Available Balance
          </Text>
          <MoneyText
            amount={availableBalance}
            currency={currency}
            className="text-3xl font-extrabold text-foreground"
          />
        </View>
        <View className="rounded-full bg-success/15 px-3 py-1">
          <Text className="text-xs font-bold text-success">Instant</Text>
        </View>
      </View>

      <Button
        isDisabled={isRequesting}
        className="rounded-full"
        onPress={onRequestPayout}
      >
        {isRequesting ? 'Requesting Payout...' : 'Request Payout →'}
      </Button>
    </View>
  );
}
