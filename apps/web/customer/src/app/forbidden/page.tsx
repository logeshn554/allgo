import { ForbiddenView } from '@org/ui-web';

export default function ForbiddenPage() {
  return (
    <ForbiddenView
      title="Access denied"
      description="Your account is not permitted to access this customer resource."
    />
  );
}
