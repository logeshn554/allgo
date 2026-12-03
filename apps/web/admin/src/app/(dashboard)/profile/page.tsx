import dynamic from 'next/dynamic';
import { redirect } from 'next/navigation';
import { AdminPageSkeleton, type SessionRow } from '@org/ui-web';
import { getServerIdentity, serverAdminGet } from '../../../lib/server-auth';

const AdminProfileClient = dynamic(
  () => import('./profile-client').then((m) => m.AdminProfileClient),
  { loading: () => <AdminPageSkeleton showHeaderCard rowsCount={4} /> },
);

export default async function AdminProfilePage() {
  const [identityResult, sessions] = await Promise.all([
    getServerIdentity(),
    serverAdminGet<SessionRow[]>('/devices/sessions'),
  ]);

  if (identityResult.status !== 'authenticated') {
    redirect('/login');
  }

  return (
    <AdminProfileClient initialIdentity={identityResult.identity} initialSessions={sessions} />
  );
}
