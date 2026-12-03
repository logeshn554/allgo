import dynamic from 'next/dynamic';
import { AdminPageSkeleton } from '@org/ui-web';
import type { AdminOrderRow, AdminRideRow } from '../../../lib/admin-types';
import { serverAdminGet } from '../../../lib/server-auth';

const AdminOrdersClient = dynamic(
  () => import('./orders-client').then((m) => m.AdminOrdersClient),
  { loading: () => <AdminPageSkeleton rowsCount={6} /> },
);

export default async function AdminOrdersPage() {
  const [orders, rides] = await Promise.all([
    serverAdminGet<AdminOrderRow[]>('/admin/orders'),
    serverAdminGet<AdminRideRow[]>('/admin/rides'),
  ]);
  return <AdminOrdersClient initialOrders={orders} initialRides={rides} />;
}
