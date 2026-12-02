'use client';

import { PolicyAuthPanel } from '@org/ui-web';
import { useRouter } from 'next/navigation';

export default function AdminLoginPage() {
  const router = useRouter();

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <PolicyAuthPanel
        appId="admin"
        brandInitial="A"
        title="AllGo Super Console"
        subtitle="Restricted platform operations sign-in"
        mode="login"
        onSuccess={() => {
          router.push('/');
          router.refresh();
        }}
      />
    </main>
  );
}
