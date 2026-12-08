import { Pressable, Text, View } from 'react-native';

export interface RatingStarsProps {
  value: number;
  max?: number;
  onChange?: (rating: number) => void;
}

export function RatingStars({ value, max = 5, onChange }: RatingStarsProps) {
  return (
    <View className="flex-row items-center gap-1" accessibilityRole="adjustable">
      {Array.from({ length: max }).map((_, index) => {
        const star = index + 1;
        const filled = star <= Math.round(value);
        if (!onChange) {
          return (
            <Text key={star} className={`text-base ${filled ? 'text-warning' : 'text-muted'}`}>
              {filled ? '★' : '☆'}
            </Text>
          );
        }
        return (
          <Pressable
            key={star}
            onPress={() => onChange(star)}
            accessibilityRole="button"
            accessibilityLabel={`Rate ${star} out of ${max}`}
            className="min-h-11 min-w-11 items-center justify-center"
          >
            <Text className={`text-xl ${filled ? 'text-warning' : 'text-muted'}`}>
              {filled ? '★' : '☆'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
