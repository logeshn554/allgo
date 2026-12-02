import { Button } from '@heroui/react';
import { ThemeSwitch } from '../components/theme-switch';

export interface HomePageProps {
  actionLabel?: string;
}

/**
 * Shared starter page component for web apps.
 */
export function HomePage({ actionLabel = 'Create Product' }: HomePageProps) {
  return (
    <main className="flex gap-4 p-8">
      <Button variant="primary">{actionLabel}</Button>
      <ThemeSwitch />
    </main>
  );
}
