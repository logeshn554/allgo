import dynamic from 'next/dynamic';
import { AdminPageSkeleton } from '@org/ui-web';
import type { AdminSettingsPayload, MerchantPlanRow } from '../../../lib/admin-types';
import { serverAdminGet } from '../../../lib/server-auth';

const AdminSettingsClient = dynamic(
  () => import('./settings-client').then((m) => m.AdminSettingsClient),
  { loading: () => <AdminPageSkeleton showHeaderCard rowsCount={6} /> },
);

export default async function AdminSettingsPage() {
  const [settingsData, plans] = await Promise.all([
    serverAdminGet<AdminSettingsPayload>('/admin/settings'),
    serverAdminGet<MerchantPlanRow[]>('/admin/subscriptions/plans'),
  ]);
  return <AdminSettingsClient initialSettings={settingsData} initialPlans={plans} />;
}
