'use client';

import { PolicyAuthPanel } from '@org/ui-web';
import { useRouter } from 'next/navigation';

export default function CustomerSignupPage() {
  const router = useRouter();

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <PolicyAuthPanel
        appId="customer"
        brandInitial="A"
        title="Create AllGo Account"
        mode="signup"
        switchModeHref="/login"
        onSuccess={() => {
          router.push('/');
          router.refresh();
        }}
      />
    </main>
  );
}
