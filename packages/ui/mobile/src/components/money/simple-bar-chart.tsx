import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

export interface BarChartDatum {
  label: string;
  value: number;
}

export interface SimpleBarChartProps {
  data: BarChartDatum[];
  height?: number;
}

export function SimpleBarChart({ data, height = 120 }: SimpleBarChartProps) {
  const max = Math.max(1, ...data.map((d) => d.value));

  return (
    <View className="border-divider gap-2 rounded-2xl border bg-surface p-4">
      <View className="flex-row items-end justify-between gap-2" style={{ height }}>
        {data.map((item) => {
          const barHeight = Math.max(6, Math.round((item.value / max) * (height - 24)));
          return (
            <View key={item.label} className="flex-1 items-center justify-end gap-1">
              <Svg width={24} height={barHeight}>
                <Rect x={0} y={0} width={24} height={barHeight} rx={6} fill="currentColor" />
              </Svg>
              <Text className="text-[10px] text-muted" numberOfLines={1}>
                {item.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
