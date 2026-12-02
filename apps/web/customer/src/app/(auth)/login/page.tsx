'use client';

import { PolicyAuthPanel } from '@org/ui-web';
import { useRouter } from 'next/navigation';

export default function CustomerLoginPage() {
  const router = useRouter();

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <PolicyAuthPanel
        appId="customer"
        brandInitial="A"
        title="AllGo Customer"
        mode="login"
        switchModeHref="/signup"
        onSuccess={() => {
          router.push('/');
          router.refresh();
        }}
      />
    </main>
  );
}
