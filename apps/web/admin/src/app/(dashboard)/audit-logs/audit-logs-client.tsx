'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Chip } from '@heroui/react';
import { AdminDataTable, appToast, type AdminDataTableColumn } from '@org/ui-web';
import type { AdminAuditLogRow } from '../../../lib/admin-types';
import { adminApi } from '../../../lib/auth';

export function AdminAuditLogsClient({
  initialLogs,
}: {
  initialLogs: AdminAuditLogRow[] | null;
}) {
  const [logs, setLogs] = useState<AdminAuditLogRow[] | null>(initialLogs);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadLogs = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await adminApi.get<AdminAuditLogRow[]>('/admin/audit-logs?limit=100');
      setLogs(data);
    } catch (err) {
      appToast.danger(
        'Refresh failed',
        err instanceof Error ? err.message : 'Unable to fetch audit logs.',
      );
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (initialLogs !== null) {
      setLogs(initialLogs);
      return;
    }
    void loadLogs();
  }, [initialLogs, loadLogs]);

  const filtered = useMemo(() => {
    if (!logs) return null;
    const term = search.trim().toLowerCase();
    if (!term) return logs;
    return logs.filter((entry) =>
      [
        entry.action,
        entry.resourceType,
        entry.resourceId ?? '',
        entry.actorUserId ?? '',
        entry.metadata ? JSON.stringify(entry.metadata) : '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  }, [logs, search]);

  const columns: AdminDataTableColumn<AdminAuditLogRow>[] = useMemo(
    () => [
      {
        id: 'action',
        header: 'Action',
        allowsSorting: true,
        sortValue: (l) => l.action,
        cell: (l) => (
          <Chip size="sm" variant="soft" color="accent">
            <Chip.Label className="font-mono text-xs">{l.action}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'resourceType',
        header: 'Resource',
        allowsSorting: true,
        sortValue: (l) => l.resourceType,
        cell: (l) => (
          <div className="flex flex-col">
            <span className="text-xs font-medium text-foreground">{l.resourceType}</span>
            <span className="font-mono text-[11px] text-muted">{l.resourceId || '—'}</span>
          </div>
        ),
      },
      {
        id: 'actorUserId',
        header: 'Actor',
        cell: (l) => (
          <span className="font-mono text-xs text-muted">{l.actorUserId || 'system'}</span>
        ),
      },
      {
        id: 'metadata',
        header: 'Details',
        cell: (l) => (
          <span className="block max-w-xs truncate font-mono text-[11px] text-muted">
            {l.metadata ? JSON.stringify(l.metadata) : '—'}
          </span>
        ),
      },
      {
        id: 'createdAt',
        header: 'Timestamp',
        allowsSorting: true,
        sortValue: (l) => new Date(l.createdAt).getTime(),
        cell: (l) => (
          <span className="text-xs text-muted">{new Date(l.createdAt).toLocaleString()}</span>
        ),
      },
    ],
    [],
  );

  return (
    <AdminDataTable
      title="Platform Audit Logs"
      description="Immutable log of administrative mutations, verifications, payouts, and policy updates."
      items={filtered}
      getRowKey={(l) => l.id}
      columns={columns}
      initialSortDescriptor={{ column: 'createdAt', direction: 'descending' }}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search action, resource, actor, or metadata..."
      emptyIcon="shield"
      emptyTitle="No audit logs found"
      emptyDescription="Administrative actions will be recorded here automatically."
      filterBar={
        <Button
          size="sm"
          variant="outline"
          isDisabled={refreshing}
          onPress={() => void loadLogs()}
        >
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </Button>
      }
    />
  );
}
