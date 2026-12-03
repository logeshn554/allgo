import { ForbiddenView } from '@org/ui-web';

export default function ForbiddenPage() {
  return (
    <ForbiddenView
      title="Merchant access denied"
      description="Your merchant account is either not verified or lacks permission for this operation."
    />
  );
}
