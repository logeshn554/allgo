import dynamic from 'next/dynamic';
import { AdminPageSkeleton, type SessionRow } from '@org/ui-web';
import { serverAdminGet } from '../../../lib/server-auth';

const AdminDevicesClient = dynamic(
  () => import('./devices-client').then((m) => m.AdminDevicesClient),
  { loading: () => <AdminPageSkeleton rowsCount={4} /> },
);

export default async function AdminDevicesPage() {
  const sessions = await serverAdminGet<SessionRow[]>('/devices/sessions');
  return <AdminDevicesClient initialSessions={sessions} />;
}
