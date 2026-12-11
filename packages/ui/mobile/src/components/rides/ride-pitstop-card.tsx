import { Switch, Text, View } from 'react-native';
import { Card, Input } from 'heroui-native';

export interface RidePitStopCardProps {
  enabled: boolean;
  onToggle: (next: boolean) => void;
  pitStopNote: string;
  onChangeNote: (text: string) => void;
}

/**
 * Shared Mobile component for AllGo Ride + Delivery Pit-Stop innovation.
 * Lets riders add a quick food, grocery, or parcel pickup stop along their ride route.
 */
export function RidePitStopCard({
  enabled,
  onToggle,
  pitStopNote,
  onChangeNote,
}: RidePitStopCardProps) {
  return (
    <Card className="rounded-3xl border border-accent/35 bg-surface p-4">
      <View className="gap-2.5">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 gap-0.5">
            <Text className="text-[11px] font-extrabold uppercase tracking-wider text-accent">
              AllGo Innovation • Ride + Delivery
            </Text>
            <Text className="text-sm font-bold text-foreground">
              Add Food / Grocery Pit-Stop
            </Text>
          </View>
          <Switch
            value={enabled}
            onValueChange={onToggle}
            trackColor={{ false: '#E8E3FA', true: '#5B33F6' }}
            thumbColor="#FFFFFF"
          />
        </View>
        <Text className="text-xs text-muted">
          Grab a takeaway, medicine, or grocery bag along your ride route without booking a separate delivery.
        </Text>
        {enabled ? (
          <Input
            value={pitStopNote}
            onChangeText={onChangeNote}
            placeholder="Pit-stop store or pickup note (e.g. Bakery on Main Rd)"
          />
        ) : null}
      </View>
    </Card>
  );
}
