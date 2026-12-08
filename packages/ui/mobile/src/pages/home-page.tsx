import { ScrollView, Text, View } from 'react-native';
import { Button } from 'heroui-native/button';
import { AppEmptyState } from '../components/app-empty-state';
import { MobileThemeSwitch } from '../components/theme-switch';

export interface MobileHomeQuickAction {
  id: string;
  title: string;
  subtitle?: string;
  onPress: () => void;
}

export interface MobileHomePageProps {
  title?: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  quickActions?: MobileHomeQuickAction[];
  emptyTitle?: string;
  emptyDescription?: string;
}

/**
 * Shared mobile home shell composed from reusable @org/ui-mobile building blocks.
 */
export function MobileHomePage({
  title = 'AllGo',
  subtitle,
  actionLabel = 'Get Started',
  onAction,
  quickActions = [],
  emptyTitle = 'Ready when you are',
  emptyDescription = 'Select an action above to begin.',
}: MobileHomePageProps) {
  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 px-5 py-6">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-2xl font-bold text-foreground">{title}</Text>
          {subtitle ? <Text className="text-sm text-muted">{subtitle}</Text> : null}
        </View>
        <MobileThemeSwitch />
      </View>

      {onAction ? (
        <View className="border-divider rounded-2xl border bg-surface p-4">
          <Button onPress={onAction}>{actionLabel}</Button>
        </View>
      ) : null}

      {quickActions.length === 0 ? (
        <AppEmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <View className="gap-2.5">
          {quickActions.map((item) => (
            <View
              key={item.id}
              className="border-divider flex-row items-center justify-between gap-3 rounded-2xl border bg-surface p-4"
            >
              <View className="flex-1 gap-0.5">
                <Text className="text-base font-semibold text-foreground">{item.title}</Text>
                {item.subtitle ? <Text className="text-xs text-muted">{item.subtitle}</Text> : null}
              </View>
              <Button size="sm" variant="secondary" onPress={item.onPress}>
                Open
              </Button>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
