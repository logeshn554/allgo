import { ReviewForm, type ReviewFormProps } from '../feedback/review-form';

export type OrderReviewPromptProps = ReviewFormProps;

export function OrderReviewPrompt(props: OrderReviewPromptProps) {
  return <ReviewForm {...props} />;
}
