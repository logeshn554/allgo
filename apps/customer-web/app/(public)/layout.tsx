import { CustomerShell } from '@/components/CustomerShell';
import { getCustomerServerSession } from '@/lib/server-auth';
import type React from 'react';

export default async function CustomerPublicLayout({ children }: { children: React.ReactNode }) {
  const session = await getCustomerServerSession();
  return <CustomerShell initialUser={session.user}>{children}</CustomerShell>;
}
