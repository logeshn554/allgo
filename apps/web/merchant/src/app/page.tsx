import { Button } from '@heroui/react';
import { ThemeSwitch } from '@org/ui-web';

export default function HomePage() {
  return (
    <main className="flex gap-4 p-8">
      <Button variant="primary">Create Product</Button>
      <ThemeSwitch />
    </main>
  );
}
