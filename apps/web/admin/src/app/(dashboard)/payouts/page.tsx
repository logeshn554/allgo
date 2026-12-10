import dynamic from 'next/dynamic';
import { AdminPageSkeleton } from '@org/ui-web';
import type { AdminPayoutRow } from '../../../lib/admin-types';
import { serverAdminGet } from '../../../lib/server-auth';

const AdminPayoutsClient = dynamic(
  () => import('./payouts-client').then((m) => m.AdminPayoutsClient),
  { loading: () => <AdminPageSkeleton rowsCount={6} /> },
);

export default async function AdminPayoutsPage() {
  const payouts = await serverAdminGet<AdminPayoutRow[]>('/admin/payouts?limit=100');
  return <AdminPayoutsClient initialPayouts={payouts} />;
}
