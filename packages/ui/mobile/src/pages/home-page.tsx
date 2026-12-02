import { Text, View } from 'react-native';
import { Button } from 'heroui-native/button';
import { MobileThemeSwitch } from '../components/theme-switch';

export interface MobileHomePageProps {
  title?: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Shared starter screen component using Uniwind and HeroUI Native.
 */
export function MobileHomePage({
  title = 'Welcome',
  subtitle,
  actionLabel = 'Get Started',
  onAction,
}: MobileHomePageProps) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background px-6">
      <Text className="text-center text-2xl font-semibold text-foreground">{title}</Text>
      {subtitle ? <Text className="text-center text-sm text-muted">{subtitle}</Text> : null}
      <View className="flex-row items-center gap-3">
        <Button onPress={onAction}>{actionLabel}</Button>
        <MobileThemeSwitch />
      </View>
    </View>
  );
}
