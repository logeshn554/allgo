import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getServerIdentity } from '../../lib/server-auth';

export default async function CustomerDashboardLayout({ children }: { children: ReactNode }) {
  const result = await getServerIdentity();
  if (result.status === 'unauthenticated') {
    redirect('/login?next=/dashboard');
  }
  if (result.status === 'forbidden') {
    redirect('/forbidden');
  }
  if (!result.identity.customerProfile) {
    redirect('/complete-profile');
  }

  return <>{children}</>;
}
