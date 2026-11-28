'use client';

import { type UserAppCredential, authSettingsApi } from '@/data/api';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  HugeiconsIcon,
  Input,
  Label,
} from '@allgo/ui';
import { Key01Icon, Shield01Icon } from '@hugeicons/core-free-icons';
import type React from 'react';
import { useCallback, useEffect, useState } from 'react';

const KNOWN_APPS = [
  { appId: 'customer', label: 'Customer App' },
  { appId: 'merchant', label: 'Merchant App' },
  { appId: 'partner', label: 'Partner App' },
  { appId: 'hub', label: 'Hub App' },
  { appId: 'admin', label: 'Admin Console' },
];

export function UserAppCredentialsCard({ userId }: { userId: string }) {
  const [credentials, setCredentials] = useState<UserAppCredential[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingApp, setActingApp] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [passwordModalApp, setPasswordModalApp] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authSettingsApi.listUserAppCredentials(userId);
      setCredentials(res.apps || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load per-app user credentials');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleResetTwoFactor = async (appId: string) => {
    setActingApp(appId);
    setMessage(null);
    setError(null);
    try {
      await authSettingsApi.resetUserAppTwoFactor(userId, appId);
      setMessage(`2FA / two-step OTP has been reset for ${appId}.`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reset per-app 2FA');
    } finally {
      setActingApp(null);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModalApp) return;
    setActingApp(passwordModalApp);
    setMessage(null);
    setError(null);
    try {
      await authSettingsApi.setUserAppPassword(userId, passwordModalApp, newPassword);
      setMessage(`Password updated for ${passwordModalApp}.`);
      setPasswordModalApp(null);
      setNewPassword('');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update per-app password');
    } finally {
      setActingApp(null);
    }
  };

  const credMap = new Map(credentials.map((c) => [c.appId, c]));
  const allAppIds = Array.from(
    new Set([...KNOWN_APPS.map((a) => a.appId), ...credentials.map((c) => c.appId)]),
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <HugeiconsIcon icon={Key01Icon} strokeWidth={2} className="size-4 text-primary" />
          Per-App Credentials &amp; Security
        </CardTitle>
        <CardDescription className="text-xs mt-0.5">
          One shared user profile with separate passwords, 2FA / two-step OTP, and login activity
          per app
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        {message && (
          <div className="p-2.5 rounded-lg bg-primary/10 text-primary border border-primary/20">
            {message}
          </div>
        )}
        {error && (
          <div className="p-2.5 rounded-lg bg-destructive/10 text-destructive border border-destructive/20">
            {error}
          </div>
        )}
        {loading ? (
          <p className="text-muted-foreground">Loading per-app user details...</p>
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border">
            {allAppIds.map((appId) => {
              const cred = credMap.get(appId);
              const label = KNOWN_APPS.find((a) => a.appId === appId)?.label || appId.toUpperCase();
              const isActing = actingApp === appId;

              return (
                <div
                  key={appId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground">{label}</span>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {appId}
                      </Badge>
                      <Badge
                        variant={cred?.hasPassword ? 'secondary' : 'outline'}
                        className="text-[10px]"
                      >
                        {cred?.hasPassword ? 'Password Set' : 'No App Password'}
                      </Badge>
                      {cred?.twoFactorEnabled ? (
                        <Badge variant="default" className="text-[10px] gap-1">
                          <HugeiconsIcon icon={Shield01Icon} strokeWidth={2} className="size-3" />
                          2FA: {cred.twoFactorMethod || 'TOTP'}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">
                          2FA Off
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground">
                      {cred?.lastLoginAt
                        ? `Last login: ${new Date(cred.lastLoginAt).toLocaleString()} (${cred.lastLoginMethod || 'unknown'})`
                        : 'No logins recorded for this app yet'}
                      {cred?.twoFactorEnabled && cred.backupCodesRemaining > 0
                        ? ` · ${cred.backupCodesRemaining} backup codes left`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isActing}
                      onClick={() => {
                        setPasswordModalApp(appId);
                        setNewPassword('');
                      }}
                    >
                      {cred?.hasPassword ? 'Reset Password' : 'Set Password'}
                    </Button>
                    {cred?.twoFactorEnabled && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={isActing}
                        onClick={() => handleResetTwoFactor(appId)}
                      >
                        {isActing ? 'Resetting...' : 'Reset 2FA'}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog open={!!passwordModalApp} onOpenChange={(open) => !open && setPasswordModalApp(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Set Password for {passwordModalApp}</DialogTitle>
            <DialogDescription>
              Updates this user&apos;s password specifically for the {passwordModalApp} app without
              affecting their passwords on other AllGo apps.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSetPassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="app-password">New Password (min 8 characters)</Label>
              <Input
                id="app-password"
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPasswordModalApp(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!!actingApp || newPassword.length < 8}>
                {actingApp ? 'Saving...' : 'Save Password'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
