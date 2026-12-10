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
      className={`items-center justify-center rounded-3xl border border-dashed border-border bg-surface/80 px-6 py-9 ${className}`.trim()}
    >
      {icon ? <View className="mb-3">{icon}</View> : null}
      <Text className="text-center text-base font-bold text-foreground">{title}</Text>
      {description ? (
        <Text className="mt-1.5 text-center text-sm leading-5 text-muted">{description}</Text>
      ) : null}
      {action ? <View className="mt-4">{action}</View> : null}
    </View>
  );
}
