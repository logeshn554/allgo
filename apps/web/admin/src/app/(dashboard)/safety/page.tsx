import dynamic from 'next/dynamic';
import { AdminPageSkeleton } from '@org/ui-web';
import type { AdminSafetyEventRow } from '../../../lib/admin-types';
import { serverAdminGet } from '../../../lib/server-auth';

const AdminSafetyClient = dynamic(
  () => import('./safety-client').then((m) => m.AdminSafetyClient),
  { loading: () => <AdminPageSkeleton rowsCount={6} /> },
);

export default async function AdminSafetyPage() {
  const events = await serverAdminGet<AdminSafetyEventRow[]>('/admin/safety-events?limit=100');
  return <AdminSafetyClient initialEvents={events} />;
}
