import { Text } from 'react-native';
import { formatCurrency } from '@org/utils';

export interface MoneyTextProps {
  amount: number | string;
  currency?: string;
  className?: string;
}

export function MoneyText({ amount, currency, className = 'text-sm font-semibold text-foreground' }: MoneyTextProps) {
  return (
    <Text accessibilityRole="text" className={className}>
      {formatCurrency(amount, currency)}
    </Text>
  );
}
