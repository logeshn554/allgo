import { CustomerShell } from '@/components/CustomerShell';
import { getCustomerServerSession } from '@/lib/server-auth';
import { redirect } from 'next/navigation';
import type React from 'react';

export default async function CustomerPrivateLayout({ children }: { children: React.ReactNode }) {
  const session = await getCustomerServerSession();

  if (!session.hasSessionCookie) {
    redirect('/login');
  }

  if (session.unauthorized) {
    redirect('/login?session_expired=1');
  }

  return <CustomerShell initialUser={session.user}>{children}</CustomerShell>;
}
