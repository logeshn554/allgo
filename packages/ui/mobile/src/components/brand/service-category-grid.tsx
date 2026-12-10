import { Pressable, Text, View } from 'react-native';
import { Card } from 'heroui-native';

export interface ServiceCategoryItem {
  id: string;
  label: string;
  iconText: string;
  badgeColor: string;
  onPress: () => void;
}

export interface ServiceCategoryGridProps {
  items?: ServiceCategoryItem[];
  onSelectFood?: () => void;
  onSelectGrocery?: () => void;
  onSelectRides?: () => void;
  onSelectParcel?: () => void;
  onSelectBundle?: () => void;
}

/**
 * Shared 4-pillar AllGo service category strip matching the AllGo brand UI.
 * Food Delivery (orange), Grocery & Instamart (emerald), Bike & Car Rides (blue), Bundle/Parcel (pink).
 */
export function ServiceCategoryGrid({
  items,
  onSelectFood,
  onSelectGrocery,
  onSelectRides,
  onSelectParcel,
  onSelectBundle,
}: ServiceCategoryGridProps) {
  const resolvedItems: ServiceCategoryItem[] = items ?? [
    {
      id: 'food',
      label: 'Food\nDelivery',
      iconText: '🍽',
      badgeColor: '#F97316',
      onPress: onSelectFood ?? (() => {}),
    },
    {
      id: 'grocery',
      label: 'Grocery &\nInstamart',
      iconText: '🛒',
      badgeColor: '#10B981',
      onPress: onSelectGrocery ?? (() => {}),
    },
    {
      id: 'rides',
      label: 'Bike & Car\nRides',
      iconText: '🛵',
      badgeColor: '#2563EB',
      onPress: onSelectRides ?? (() => {}),
    },
    {
      id: onSelectParcel ? 'parcel' : 'bundle',
      label: onSelectParcel ? 'Parcel\nDelivery' : 'Multi-Store\nBundle',
      iconText: '📦',
      badgeColor: '#EC4899',
      onPress: onSelectParcel ?? onSelectBundle ?? (() => {}),
    },
  ];

  return (
    <Card className="rounded-3xl border border-border bg-surface p-3.5">
      <View className="flex-row items-start justify-between gap-2">
        {resolvedItems.map((item) => (
          <Pressable
            key={item.id}
            onPress={item.onPress}
            className="flex-1 items-center gap-2 py-1 active:opacity-75"
          >
            <View
              className="h-12 w-12 items-center justify-center rounded-full"
              style={{ backgroundColor: item.badgeColor }}
            >
              <Text className="text-lg">{item.iconText}</Text>
            </View>
            <Text className="text-center text-[11px] font-semibold leading-tight text-foreground">
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}
