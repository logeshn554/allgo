import { ForbiddenView } from '@org/ui-web';

export default function ForbiddenPage() {
  return (
    <ForbiddenView
      title="Admin access required"
      description="Your account does not have an active platform staff role or permission for Admin Console."
    />
  );
}
