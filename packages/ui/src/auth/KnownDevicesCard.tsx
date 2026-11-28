'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, AlertDescription } from '../components/alert';
import { Badge } from '../components/badge';
import { Button } from '../components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/card';

export interface KnownDeviceSessionItem {
  id: string;
  deviceId: string;
  appId?: string;
  platform: string;
  deviceName: string | null;
  ipAddress: string | null;
  loginMethod: string | null;
  isCurrent?: boolean;
  isTrusted?: boolean;
  trustedAt?: string | null;
  firstSeenAt?: string;
  lastActiveAt: string;
}

export interface KnownDevicesCardProps {
  appId?: string;
  apiBaseUrl?: string;
  onCurrentSessionRevoked?: () => void;
}

function getCsrfCookie(appId?: string): string | null {
  if (typeof document === 'undefined') return null;
  const normalized = (appId || 'default').trim().toLowerCase();
  const safe = normalized.replace(/[^a-z0-9_-]/g, '');
  const appCsrfName =
    !normalized || normalized === 'default' || normalized === 'admin'
      ? 'allgo_csrf_token'
      : `allgo_csrf_${safe}`;
  for (const name of [appCsrfName, 'allgo_csrf_token']) {
    const match = document.cookie.match(new RegExp(`(^|;\\s*)(${name})=([^;]*)`));
    if (match && typeof match[3] === 'string') {
      return decodeURIComponent(match[3]);
    }
  }
  return null;
}

export function KnownDevicesCard({
  appId = 'customer',
  apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000',
  onCurrentSessionRevoked,
}: KnownDevicesCardProps) {
  const baseUrl = apiBaseUrl.replace(/\/+$/, '');
  const [sessions, setSessions] = useState<KnownDeviceSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const csrf = getCsrfCookie(appId);
      const res = await fetch(`${baseUrl}${path}`, {
        ...init,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-AllGo-Client': 'web',
          'X-AllGo-App': appId,
          ...(csrf ? { 'X-AllGo-CSRF': csrf } : {}),
          ...(init?.headers || {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || 'Device request failed.');
      }
      return data as T;
    },
    [baseUrl, appId],
  );

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await request<{ sessions: KnownDeviceSessionItem[] }>('/v1/auth/sessions');
      setSessions(data.sessions || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load known devices.');
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleToggleTrust = async (device: KnownDeviceSessionItem) => {
    setBusyId(device.deviceId);
    setError(null);
    try {
      const nextTrusted = !device.isTrusted;
      await request(`/v1/auth/sessions/${encodeURIComponent(device.deviceId)}/trust`, {
        method: nextTrusted ? 'POST' : 'DELETE',
      });
      setSessions((prev) =>
        prev.map((s) =>
          s.deviceId === device.deviceId
            ? {
                ...s,
                isTrusted: nextTrusted,
                trustedAt: nextTrusted ? new Date().toISOString() : null,
              }
            : s,
        ),
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to update device trust.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (device: KnownDeviceSessionItem) => {
    setBusyId(device.deviceId);
    setError(null);
    try {
      await request(`/v1/auth/sessions/${encodeURIComponent(device.deviceId)}`, {
        method: 'DELETE',
      });
      if (device.isCurrent) {
        onCurrentSessionRevoked?.();
        return;
      }
      setSessions((prev) => prev.filter((s) => s.deviceId !== device.deviceId));
    } catch (err: any) {
      setError(err?.message || 'Failed to revoke device.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeOthers = async () => {
    setBusyId('__others__');
    setError(null);
    try {
      await request('/v1/auth/sessions/others', { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.isCurrent));
    } catch (err: any) {
      setError(err?.message || 'Failed to sign out other devices.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-base">Known Devices &amp; Active Sessions</CardTitle>
          <CardDescription className="text-xs mt-1">
            Review every browser and mobile device signed into your account. Trust recognized
            devices or revoke any unrecognized session immediately.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading || busyId !== null}
            onClick={() => void loadSessions()}
          >
            Refresh
          </Button>
          {sessions.some((s) => !s.isCurrent) && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busyId !== null}
              onClick={() => void handleRevokeOthers()}
            >
              Sign out others
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading known devices…</p>
        ) : sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active device sessions found.</p>
        ) : (
          sessions.map((s) => (
            <div
              key={s.deviceId}
              className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{s.deviceName || s.deviceId}</span>
                  {s.isCurrent && <Badge variant="default">This device</Badge>}
                  {s.isTrusted ? (
                    <Badge variant="secondary">Known &amp; Trusted</Badge>
                  ) : (
                    <Badge variant="outline">Unverified device</Badge>
                  )}
                  <Badge variant="outline">{s.platform}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  IP: {s.ipAddress || 'Unknown'} · Method: {s.loginMethod || 'Session'} · Last
                  active: {new Date(s.lastActiveAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyId !== null}
                  onClick={() => void handleToggleTrust(s)}
                >
                  {s.isTrusted ? 'Untrust' : 'Trust device'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  disabled={busyId !== null}
                  onClick={() => void handleRevoke(s)}
                >
                  {s.isCurrent ? 'Sign out' : 'Revoke'}
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
