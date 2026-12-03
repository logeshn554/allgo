import dynamic from 'next/dynamic';
import { AdminPageSkeleton } from '@org/ui-web';
import type { AdminUserRow } from '../../../lib/admin-types';
import { serverAdminGet } from '../../../lib/server-auth';

const AdminUsersClient = dynamic(() => import('./users-client').then((m) => m.AdminUsersClient), {
  loading: () => <AdminPageSkeleton showHeaderCard rowsCount={6} />,
});

export default async function AdminUsersPage() {
  const users = await serverAdminGet<AdminUserRow[]>('/admin/users?limit=100');
  return <AdminUsersClient initialUsers={users} />;
}
