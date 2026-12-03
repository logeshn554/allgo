import dynamic from 'next/dynamic';
import { AdminPageSkeleton } from '@org/ui-web';
import type { AdminMerchantRow } from '../../../lib/admin-types';
import { serverAdminGet } from '../../../lib/server-auth';

const AdminMerchantsClient = dynamic(
  () => import('./merchants-client').then((m) => m.AdminMerchantsClient),
  { loading: () => <AdminPageSkeleton rowsCount={6} /> },
);

export default async function AdminMerchantsPage() {
  const merchants = await serverAdminGet<AdminMerchantRow[]>('/admin/merchants');
  return <AdminMerchantsClient initialMerchants={merchants} />;
}
