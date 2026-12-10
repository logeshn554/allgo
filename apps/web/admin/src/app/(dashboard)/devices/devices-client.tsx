'use client';

import { useCallback, useEffect, useState } from 'react';
import { Skeleton } from '@heroui/react';
import { DeviceSessionsPanel, appToast, type SessionRow } from '@org/ui-web';
import { adminApi } from '../../../lib/auth';

export function AdminDevicesClient({ initialSessions }: { initialSessions: SessionRow[] | null }) {
  const [sessions, setSessions] = useState<SessionRow[] | null>(initialSessions);

  const loadSessions = useCallback(async () => {
    const data = await adminApi.get<SessionRow[]>('/devices/sessions');
    setSessions(data);
  }, []);

  useEffect(() => {
    if (initialSessions !== null) {
      setSessions(initialSessions);
      return;
    }
    void loadSessions().catch(() => {
      setSessions([]);
    });
  }, [initialSessions, loadSessions]);

  if (sessions === null) {
    return <Skeleton className="h-48 w-full rounded-2xl" />;
  }

  return (
    <DeviceSessionsPanel
      sessions={sessions}
      onRevokeSession={async (sessionId) => {
        try {
          await adminApi.delete(`/devices/sessions/${sessionId}`);
          appToast.success('Session revoked', 'The selected device session was terminated.');
          await loadSessions();
        } catch (err) {
          appToast.danger(
            'Revocation failed',
            err instanceof Error ? err.message : 'Unable to revoke the selected session.',
          );
        }
      }}
      onRevokeOtherSessions={async () => {
        try {
          await adminApi.post('/devices/sessions/revoke-others');
          appToast.success('Other sessions revoked', 'Only your current device remains active.');
          await loadSessions();
        } catch (err) {
          appToast.danger(
            'Revocation failed',
            err instanceof Error ? err.message : 'Unable to revoke other sessions.',
          );
        }
      }}
    />
  );
}
