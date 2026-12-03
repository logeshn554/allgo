'use client';

import { useMemo, useState } from 'react';
import { Button, Chip } from '@heroui/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { LaptopIcon, Logout01Icon, SmartPhone01Icon } from '@hugeicons/core-free-icons';
import { AdminDataTable, type AdminDataTableColumn } from './tables/admin-data-table';

export interface SessionRow {
  sessionId: string;
  deviceName: string | null;
  deviceType: string | null;
  appId: string | null;
  ipAddress: string | null;
  isCurrent: boolean;
  lastActiveAt: string | null;
  expiresAt: string;
}

export interface DeviceSessionsPanelProps {
  sessions: SessionRow[];
  onRevokeSession: (sessionId: string) => Promise<void>;
  onRevokeOtherSessions: () => Promise<void>;
}

const MOBILE_TYPES = new Set(['mobile', 'ios', 'android', 'phone', 'tablet']);

function toTime(value: string | null): number {
  if (!value) return 0;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** "just now", "5 min ago", "3 hr ago", "2 days ago", else a short date. */
function formatRelative(value: string | null): string {
  const t = toTime(value);
  if (!t) return 'Never';
  const diff = Date.now() - t;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return new Date(t).toLocaleDateString('en-IN', { dateStyle: 'medium' });
}

function formatDate(value: string): string {
  const t = toTime(value);
  return t ? new Date(t).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—';
}

export function DeviceSessionsPanel({
  sessions,
  onRevokeSession,
  onRevokeOtherSessions,
}: DeviceSessionsPanelProps) {
  const [search, setSearch] = useState('');
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const filteredSessions = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return sessions;
    return sessions.filter((s) =>
      [s.deviceName || 'Browser Session', s.deviceType || '', s.appId || '', s.ipAddress || '']
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  }, [sessions, search]);

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  const columns: AdminDataTableColumn<SessionRow>[] = useMemo(
    () => [
      {
        id: 'device',
        header: 'Device',
        allowsSorting: true,
        sortValue: (s) => (s.deviceName || 'Browser Session').toLowerCase(),
        cell: (s) => {
          const isMobile = MOBILE_TYPES.has(s.deviceType?.toLowerCase() ?? '');

          return (
            <div className="flex items-center gap-3">
              <span
                className={[
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                  s.isCurrent
                    ? 'border-success/30 bg-success/10 text-success'
                    : 'border-border bg-surface-secondary text-muted',
                ].join(' ')}
              >
                <HugeiconsIcon
                  icon={isMobile ? SmartPhone01Icon : LaptopIcon}
                  size={18}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </span>
              <div className="flex min-w-0 flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">
                    {s.deviceName || 'Browser Session'}
                  </span>
                  {s.isCurrent ? (
                    <Chip size="sm" variant="soft" color="success">
                      <Chip.Label>This device</Chip.Label>
                    </Chip>
                  ) : null}
                </div>
                <span className="text-xs text-muted capitalize">
                  {s.deviceType || 'Web browser'}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        id: 'appId',
        header: 'Application',
        allowsSorting: true,
        sortValue: (s) => s.appId || '',
        cell: (s) =>
          s.appId ? (
            <Chip size="sm" variant="soft" color="default">
              <Chip.Label className="uppercase">{s.appId}</Chip.Label>
            </Chip>
          ) : (
            <span className="text-xs text-muted">Web</span>
          ),
      },
      {
        id: 'ipAddress',
        header: 'IP address',
        allowsSorting: true,
        sortValue: (s) => s.ipAddress || '',
        cell: (s) => (
          <span className="font-mono text-xs text-muted">{s.ipAddress || 'Unknown'}</span>
        ),
      },
      {
        id: 'lastActiveAt',
        header: 'Last active',
        allowsSorting: true,
        sortValue: (s) => (s.isCurrent ? Number.MAX_SAFE_INTEGER : toTime(s.lastActiveAt)),
        cell: (s) =>
          s.isCurrent ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
              Active now
            </span>
          ) : (
            <span
              className="text-xs text-muted tabular-nums"
              title={s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString('en-IN') : undefined}
            >
              {formatRelative(s.lastActiveAt)}
            </span>
          ),
      },
      {
        id: 'expiresAt',
        header: 'Expires',
        allowsSorting: true,
        sortValue: (s) => toTime(s.expiresAt),
        cell: (s) => (
          <span className="text-xs text-muted tabular-nums">{formatDate(s.expiresAt)}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'end',
        cell: (s) =>
          !s.isCurrent ? (
            <Button
              size="sm"
              variant="danger-soft"
              isDisabled={revokingId === s.sessionId || revokingOthers}
              onPress={async () => {
                setRevokingId(s.sessionId);
                try {
                  await onRevokeSession(s.sessionId);
                } finally {
                  setRevokingId(null);
                }
              }}
            >
              {revokingId === s.sessionId ? 'Revoking…' : 'Revoke'}
            </Button>
          ) : (
            <span className="text-xs text-muted">—</span>
          ),
      },
    ],
    [revokingId, revokingOthers, onRevokeSession],
  );

  return (
    <AdminDataTable
      title="Active devices & sessions"
      description="Devices signed in to your account. Revoke any you don't recognise."
      items={filteredSessions}
      getRowKey={(s) => s.sessionId}
      columns={columns}
      initialSortDescriptor={{ column: 'lastActiveAt', direction: 'descending' }}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search device, app or IP…"
      emptyIcon="devices"
      emptyTitle={search ? 'No sessions match your search' : 'No active sessions found'}
      emptyDescription={
        search
          ? 'Try a different device name, app or IP address.'
          : 'Signed-in browsers and mobile devices will appear here.'
      }
      toolbarActions={
        otherSessionsCount > 0 ? (
          <Button
            size="sm"
            variant="danger-soft"
            isDisabled={revokingOthers}
            onPress={async () => {
              setRevokingOthers(true);
              try {
                await onRevokeOtherSessions();
              } finally {
                setRevokingOthers(false);
              }
            }}
          >
            <HugeiconsIcon icon={Logout01Icon} className="h-4 w-4" />
            {revokingOthers
              ? 'Signing out…'
              : `Sign out other devices (${otherSessionsCount})`}
          </Button>
        ) : null
      }
    />
  );
}