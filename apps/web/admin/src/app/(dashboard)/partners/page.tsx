import dynamic from 'next/dynamic';
import { AdminPageSkeleton } from '@org/ui-web';
import type { AdminPartnerRow } from '../../../lib/admin-types';
import { serverAdminGet } from '../../../lib/server-auth';

const AdminPartnersClient = dynamic(
  () => import('./partners-client').then((m) => m.AdminPartnersClient),
  { loading: () => <AdminPageSkeleton rowsCount={6} /> },
);

export default async function AdminPartnersPage() {
  const partners = await serverAdminGet<AdminPartnerRow[]>('/admin/partners');
  return <AdminPartnersClient initialPartners={partners} />;
}
