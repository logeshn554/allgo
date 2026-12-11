import dynamic from 'next/dynamic';
import { AdminPageSkeleton } from '@org/ui-web';
import type { AdminAuditLogRow } from '../../../lib/admin-types';
import { serverAdminGet } from '../../../lib/server-auth';

const AdminAuditLogsClient = dynamic(
  () => import('./audit-logs-client').then((m) => m.AdminAuditLogsClient),
  { loading: () => <AdminPageSkeleton rowsCount={6} /> },
);

export default async function AdminAuditLogsPage() {
  const logs = await serverAdminGet<AdminAuditLogRow[]>('/admin/audit-logs?limit=100');
  return <AdminAuditLogsClient initialLogs={logs} />;
}
