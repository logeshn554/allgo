import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

export interface BrandHeaderProps {
  title?: string;
  subtitle?: string;
  roleLabel?: string;
  rightSlot?: ReactNode;
}

/**
 * Shared AllGo brand header used across Customer, Driver, and Merchant apps.
 * Updating this component updates branding simultaneously across all mobile apps.
 */
export function BrandHeader({
  title = 'AllGo',
  subtitle = 'YOUR EVERYDAY, DELIVERED',
  roleLabel,
  rightSlot,
}: BrandHeaderProps) {
  return (
    <View className="flex-row items-center justify-between gap-3 py-1">
      <View className="flex-row items-center gap-3">
        <View className="relative h-11 w-11 items-center justify-center rounded-2xl bg-accent">
          <Text className="text-xl font-extrabold text-accent-foreground">A</Text>
          <View
            className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-background"
            style={{ backgroundColor: '#FF7A2F' }}
          />
        </View>
        <View className="gap-0.5">
          <View className="flex-row items-center gap-2">
            <Text className="text-xl font-extrabold tracking-tight text-foreground">{title}</Text>
            {roleLabel ? (
              <View className="rounded-full bg-surface-secondary px-2.5 py-0.5">
                <Text className="text-[11px] font-semibold uppercase tracking-wide text-accent">
                  {roleLabel}
                </Text>
              </View>
            ) : null}
          </View>
          <Text className="text-[10px] font-semibold tracking-widest text-muted">{subtitle}</Text>
        </View>
      </View>
      {rightSlot ? <View>{rightSlot}</View> : null}
    </View>
  );
}
