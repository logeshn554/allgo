import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { AdminConsoleShell } from '../../components/admin-console-shell';
import { getServerIdentity } from '../../lib/server-auth';

export default async function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const result = await getServerIdentity();
  if (result.status === 'unauthenticated') {
    redirect('/login');
  }
  if (
    result.status === 'forbidden' ||
    !result.identity.platformStaff ||
    result.identity.platformStaff.status !== 'active'
  ) {
    redirect('/forbidden');
  }

  return <AdminConsoleShell identity={result.identity}>{children}</AdminConsoleShell>;
}
