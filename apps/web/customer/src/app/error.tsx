'use client';

import { RouteErrorView } from '@org/ui-web';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorView error={error} onReset={reset} />;
}
