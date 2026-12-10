'use client';

import { useState } from 'react';
import { Button } from '@heroui/react';
import { AppInput } from '../inputs/app-inputs';

export interface StarRatingFormProps {
  title?: string;
  placeholder?: string;
  submitLabel?: string;
  isSubmitting?: boolean;
  onSubmit: (rating: number, comment: string) => void | Promise<void>;
  onCancel?: () => void;
}

/**
 * Shared Web 1–5 star rating and optional feedback comment form.
 */
export function StarRatingForm({
  title = 'Rate your experience',
  placeholder = 'Share optional feedback...',
  submitLabel = 'Submit Review',
  isSubmitting = false,
  onSubmit,
  onCancel,
}: StarRatingFormProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  return (
    <div className="space-y-3 rounded-xl border border-accent/30 bg-surface-secondary p-4">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Button
            key={star}
            size="sm"
            variant={rating >= star ? 'primary' : 'outline'}
            onPress={() => setRating(star)}
          >
            {star} ★
          </Button>
        ))}
      </div>
      <AppInput
        name="reviewComment"
        label="Feedback (optional)"
        placeholder={placeholder}
        value={comment}
        onChange={setComment}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          isDisabled={isSubmitting}
          onPress={() => void onSubmit(rating, comment.trim())}
        >
          {isSubmitting ? 'Submitting...' : submitLabel}
        </Button>
        {onCancel ? (
          <Button size="sm" variant="ghost" onPress={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
}
