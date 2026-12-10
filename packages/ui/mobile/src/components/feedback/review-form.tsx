import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from 'heroui-native/button';
import { RatingStars } from '../primitives/rating-stars';

export interface ReviewFormProps {
  onSubmit: (rating: number, comment: string) => void;
  isSubmitting?: boolean;
}

export function ReviewForm({ onSubmit, isSubmitting = false }: ReviewFormProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  return (
    <View className="border-border gap-3 rounded-3xl border bg-surface shadow-sm p-4">
      <Text className="text-sm font-semibold text-foreground">Rate your experience</Text>
      <RatingStars value={rating} onChange={setRating} />
      <TextInput
        value={comment}
        onChangeText={setComment}
        placeholder="Share optional feedback..."
        multiline
        numberOfLines={3}
        accessibilityLabel="Review comment"
        className="border-border min-h-20 rounded-xl border bg-background p-3 text-sm text-foreground"
      />
      <Button isDisabled={isSubmitting} onPress={() => onSubmit(rating, comment)}>
        Submit Review
      </Button>
    </View>
  );
}
