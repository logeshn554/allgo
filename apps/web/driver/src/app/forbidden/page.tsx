import { ForbiddenView } from '@org/ui-web';

export default function ForbiddenPage() {
  return (
    <ForbiddenView
      title="Partner access denied"
      description="Your mobility partner account is not approved or lacks permission for this route."
    />
  );
}
