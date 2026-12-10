import { Text, View } from 'react-native';
import { Button, Card } from 'heroui-native';

export interface BundlePromoBannerProps {
  badgeLabel?: string;
  title?: string;
  description?: string;
  ctaLabel?: string;
  onPress: () => void;
}

/**
 * Shared Electric Violet featured promo banner for AllGo Multi-Store Bundle Delivery.
 */
export function BundlePromoBanner({
  badgeLabel = 'ALL-IN-ONE BUNDLE • 1 DELIVERY FEE',
  title = 'Bundle Food + Groceries in One Delivery',
  description = 'Order together from nearby restaurants & grocery stores—one driver picks up groceries first and hot food last.',
  ctaLabel = 'Bundle Now →',
  onPress,
}: BundlePromoBannerProps) {
  return (
    <Card className="rounded-3xl bg-accent p-4">
      <View className="gap-2.5">
        <View
          className="self-start rounded-full px-3 py-1"
          style={{ backgroundColor: '#FF7A2F' }}
        >
          <Text className="text-[10px] font-extrabold tracking-wider text-white">
            {badgeLabel}
          </Text>
        </View>
        <Text className="text-lg font-extrabold leading-snug text-accent-foreground">
          {title}
        </Text>
        <Text className="text-xs leading-relaxed text-accent-foreground/85">
          {description}
        </Text>
        <Button
          size="sm"
          variant="secondary"
          className="mt-1 self-start rounded-full px-4"
          onPress={onPress}
        >
          <Button.Label>{ctaLabel}</Button.Label>
        </Button>
      </View>
    </Card>
  );
}
