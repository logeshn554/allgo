import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

export interface AppEmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}

/**
 * Standard empty state for mobile lists, tables, carts, and feeds.
 */
export function AppEmptyState({
  title,
  description,
  action,
  icon,
  className = '',
}: AppEmptyStateProps) {
  return (
    <View
      className={`border-divider items-center justify-center rounded-2xl border border-dashed bg-surface/60 px-6 py-8 ${className}`.trim()}
    >
      {icon ? <View className="mb-3">{icon}</View> : null}
      <Text className="text-center text-base font-semibold text-foreground">{title}</Text>
      {description ? (
        <Text className="mt-1 text-center text-sm text-muted">{description}</Text>
      ) : null}
      {action ? <View className="mt-4">{action}</View> : null}
    </View>
  );
}
