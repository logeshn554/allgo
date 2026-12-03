import dynamic from 'next/dynamic';
import { AdminPageSkeleton } from '@org/ui-web';
import type { DashboardMetrics } from '../../lib/admin-types';
import { serverAdminGet } from '../../lib/server-auth';

const AdminAnalyticsClient = dynamic(
  () => import('./analytics-client').then((m) => m.AdminAnalyticsClient),
  { loading: () => <AdminPageSkeleton statsCount={8} rowsCount={3} /> },
);

export default async function AdminAnalyticsPage() {
  const metrics = await serverAdminGet<DashboardMetrics>('/admin/dashboard');
  return <AdminAnalyticsClient initialMetrics={metrics} />;
}
