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
    <View className="border-divider gap-3 rounded-2xl border bg-surface p-4">
      <View className="gap-0.5">
        <Text className="text-xs font-medium text-muted">Available Balance</Text>
        <MoneyText
          amount={availableBalance}
          currency={currency}
          className="text-2xl font-bold text-foreground"
        />
      </View>
      <Button isDisabled={isRequesting} onPress={onRequestPayout}>
        Request Payout
      </Button>
    </View>
  );
}
