'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertDialog,
  Button,
  Card,
  Chip,
  Drawer,
  Form,
  Separator,
  Skeleton,
  Surface,
  Tabs,
} from '@heroui/react';
import {
  AdminIcon,
  AppAvatar,
  AppButton,
  AppInput,
  AppSelect,
  AppSwitch,
  appToast,
} from '@org/ui-web';
import type { AdminUserDetail } from '../../../lib/admin-types';
import { adminApi, adminAuthClient } from '../../../lib/auth';
import { SuspendUserModal } from './suspend-user-modal';

export const ALL_USER_ROLE_OPTIONS = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'operations_manager', label: 'Operations Manager' },
  { value: 'support_manager', label: 'Support Manager' },
  { value: 'finance_manager', label: 'Finance Manager' },
  { value: 'verification_manager', label: 'Verification Manager' },
  { value: 'content_moderator', label: 'Content Moderator' },
  { value: 'customer', label: 'Customer' },
  { value: 'merchant', label: 'Merchant' },
  { value: 'driver', label: 'Driver' },
];

const PLATFORM_ROLES_SET = new Set([
  'super_admin',
  'admin',
  'operations_manager',
  'support_manager',
  'finance_manager',
  'verification_manager',
  'content_moderator',
]);

function formatDateTime(value?: string | Date | null): string {
  if (!value) return 'N/A';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function UserDetailDrawer({
  userId,
  initialTab = 'overview',
  isOpen,
  onOpenChange,
  onUserUpdated,
}: {
  userId: string | null;
  initialTab?: 'overview' | 'edit' | 'security' | 'audit';
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onUserUpdated: () => Promise<void>;
}) {
  const [tab, setTab] = useState<'overview' | 'edit' | 'security' | 'audit'>(initialTab);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [role, setRole] = useState('customer');
  const [department, setDepartment] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneNumberVerified, setPhoneNumberVerified] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [impersonating, setImpersonating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const loadDetail = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const data = await adminApi.get<AdminUserDetail>(`/admin/users/${id}`);
      setDetail(data);
      setName(data.user.name);
      setEmail(data.user.email);
      setPhoneNumber(data.user.phoneNumber ?? '');
      setRole(data.user.role || 'customer');
      setDepartment(data.platformStaff?.department ?? '');
      setEmailVerified(Boolean(data.user.emailVerified));
      setPhoneNumberVerified(Boolean(data.user.phoneNumberVerified));
    } catch (err) {
      appToast.danger(
        'Failed to load user',
        err instanceof Error ? err.message : 'Unable to fetch user details.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && userId) {
      setNewPassword('');
      void loadDetail(userId);
    } else if (!isOpen) {
      setDetail(null);
    }
  }, [isOpen, userId, loadDetail]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSavingProfile(true);
    try {
      await adminApi.patch(`/admin/users/${userId}`, {
        name,
        email,
        phoneNumber: phoneNumber.trim() ? phoneNumber.trim() : null,
        role,
        emailVerified,
        phoneNumberVerified,
        ...(PLATFORM_ROLES_SET.has(role)
          ? { department: department.trim() ? department.trim() : null }
          : {}),
      });
      appToast.success('User updated', 'Changes saved cleanly.');
      await Promise.all([loadDetail(userId), onUserUpdated()]);
    } catch (err) {
      appToast.danger('Update failed', err instanceof Error ? err.message : 'Unable to save user.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSetPassword(e: FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSavingPassword(true);
    try {
      await adminApi.post(`/admin/users/${userId}/password`, { newPassword });
      setNewPassword('');
      appToast.success('Password updated', 'User credentials updated via Better Auth.');
      await loadDetail(userId);
    } catch (err) {
      appToast.danger(
        'Password reset failed',
        err instanceof Error ? err.message : 'Unable to update password.',
      );
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    if (!userId) return;
    await adminApi.delete(`/admin/users/${userId}/sessions/${sessionId}`);
    appToast.success('Session revoked', 'Device session terminated.');
    await loadDetail(userId);
  }

  async function handleRevokeAllSessions() {
    if (!userId) return;
    setRevokingSessions(true);
    try {
      await adminApi.delete(`/admin/users/${userId}/sessions`);
      appToast.success('All sessions revoked', 'User signed out from all devices.');
      await loadDetail(userId);
    } finally {
      setRevokingSessions(false);
    }
  }

  async function handleReactivate() {
    if (!userId) return;
    try {
      await adminApi.patch(`/admin/users/${userId}/status`, { banned: false });
      appToast.success('User reactivated', 'Account suspension lifted.');
      await Promise.all([loadDetail(userId), onUserUpdated()]);
    } catch (err) {
      appToast.danger(
        'Reactivate failed',
        err instanceof Error ? err.message : 'Unable to reactivate account.',
      );
    }
  }

  async function handleImpersonate() {
    if (!userId) return;
    setImpersonating(true);
    try {
      const res = await adminAuthClient.admin.impersonateUser({ userId });
      if (res.error) {
        throw new Error(res.error.message || 'Unable to impersonate user.');
      }
      appToast.success('Impersonation active', 'Session switched to target user.');
      await loadDetail(userId);
    } catch (err) {
      appToast.danger(
        'Impersonation failed',
        err instanceof Error ? err.message : 'Unable to impersonate user.',
      );
    } finally {
      setImpersonating(false);
    }
  }

  async function handleDeleteUser() {
    if (!userId) return;
    setDeleting(true);
    try {
      await adminApi.delete(`/admin/users/${userId}`);
      appToast.success('User deleted', 'Account permanently removed.');
      onOpenChange(false);
      await onUserUpdated();
    } catch (err) {
      appToast.danger(
        'Delete failed',
        err instanceof Error ? err.message : 'Unable to delete account.',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Drawer isOpen={isOpen} onOpenChange={onOpenChange}>
        <Drawer.Backdrop>
          <Drawer.Content placement="right">
            <Drawer.Dialog className="flex h-full w-full max-w-xl flex-col bg-surface p-0 outline-none">
              <Drawer.CloseTrigger />
              <Drawer.Header className="border-b border-border px-6 py-4">
                {detail ? (
                  <div className="flex items-center gap-3 pr-8">
                    <AppAvatar
                      name={detail.user.name}
                      src={detail.user.image}
                      color="accent"
                      size="md"
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex flex-wrap items-center gap-2">
                        <Drawer.Heading className="truncate text-base font-semibold">
                          {detail.user.name}
                        </Drawer.Heading>
                        <Chip
                          size="sm"
                          variant="soft"
                          color={detail.user.banned ? 'danger' : 'success'}
                        >
                          <Chip.Label>{detail.user.banned ? 'Suspended' : 'Active'}</Chip.Label>
                        </Chip>
                      </div>
                      <p className="truncate text-xs text-muted">{detail.user.email}</p>
                    </div>
                  </div>
                ) : (
                  <Drawer.Heading>User Details</Drawer.Heading>
                )}
              </Drawer.Header>

              <Drawer.Body className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
                {loading && !detail ? (
                  <div className="flex flex-col gap-3">
                    <Skeleton className="h-10 w-full rounded-xl" />
                    <Skeleton className="h-32 w-full rounded-2xl" />
                    <Skeleton className="h-32 w-full rounded-2xl" />
                  </div>
                ) : detail ? (
                  <>
                    <Tabs
                      selectedKey={tab}
                      onSelectionChange={(k) =>
                        setTab(k as 'overview' | 'edit' | 'security' | 'audit')
                      }
                      aria-label="User management tabs"
                    >
                      <Tabs.ListContainer>
                        <Tabs.List>
                          <Tabs.Tab id="overview">
                            Overview
                            <Tabs.Indicator />
                          </Tabs.Tab>
                          <Tabs.Tab id="edit">
                            Edit Profile
                            <Tabs.Indicator />
                          </Tabs.Tab>
                          <Tabs.Tab id="security">
                            Security ({detail.sessions.length})
                            <Tabs.Indicator />
                          </Tabs.Tab>
                          <Tabs.Tab id="audit">
                            Audit ({detail.auditLogs.length})
                            <Tabs.Indicator />
                          </Tabs.Tab>
                        </Tabs.List>
                      </Tabs.ListContainer>
                    </Tabs>

                    {tab === 'overview' ? (
                      <div className="flex flex-col gap-4">
                        <Surface
                          variant="secondary"
                          className="flex flex-col gap-3 rounded-2xl border border-border p-4"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted">Account ID</span>
                            <Button
                              size="sm"
                              variant="ghost"
                              onPress={() => {
                                void navigator.clipboard?.writeText(detail.user.id);
                                appToast.info('Copied ID', detail.user.id);
                              }}
                            >
                              <AdminIcon name="copy" />
                              <span className="font-mono text-xs">
                                {detail.user.id.slice(0, 12)}...
                              </span>
                            </Button>
                          </div>
                          <Separator />
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <p className="text-muted">Role</p>
                              <p className="mt-0.5 font-medium text-foreground capitalize">
                                {(detail.user.role || 'customer').replace(/_/g, ' ')}
                              </p>
                            </div>
                            <div>
                              <p className="text-muted">Joined</p>
                              <p className="mt-0.5 font-medium text-foreground">
                                {formatDateTime(detail.user.createdAt)}
                              </p>
                            </div>
                            <div>
                              <p className="text-muted">Email Status</p>
                              <Chip
                                size="sm"
                                variant="soft"
                                color={detail.user.emailVerified ? 'success' : 'warning'}
                                className="mt-1"
                              >
                                <Chip.Label>
                                  {detail.user.emailVerified ? 'Verified' : 'Unverified'}
                                </Chip.Label>
                              </Chip>
                            </div>
                            <div>
                              <p className="text-muted">Phone Number</p>
                              <div className="mt-0.5 flex items-center gap-1.5">
                                <span className="font-medium text-foreground">
                                  {detail.user.phoneNumber || 'Not set'}
                                </span>
                                {detail.user.phoneNumber ? (
                                  <Chip
                                    size="sm"
                                    variant="soft"
                                    color={detail.user.phoneNumberVerified ? 'success' : 'warning'}
                                  >
                                    <Chip.Label>
                                      {detail.user.phoneNumberVerified ? 'Verified' : 'Unverified'}
                                    </Chip.Label>
                                  </Chip>
                                ) : null}
                              </div>
                            </div>
                          </div>
                          {detail.user.banned ? (
                            <>
                              <Separator />
                              <div className="flex flex-col gap-1 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium text-danger">
                                    Suspension Details
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-muted">
                                    <AdminIcon name="clock" className="h-3.5 w-3.5" />
                                    {detail.user.banExpires
                                      ? `Until ${formatDateTime(detail.user.banExpires)}`
                                      : 'Permanent'}
                                  </span>
                                </div>
                                <p className="text-muted">
                                  {detail.user.banReason || 'Suspended by administrator'}
                                </p>
                              </div>
                            </>
                          ) : null}
                        </Surface>

                        <Card className="rounded-2xl border border-border bg-surface p-4 shadow-none">
                          <Card.Header className="p-0 pb-2">
                            <Card.Title className="text-sm font-semibold">
                              Linked Profiles
                            </Card.Title>
                          </Card.Header>
                          <Card.Content className="flex flex-col gap-2.5 p-0 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-muted">Platform Staff</span>
                              <span className="font-medium text-foreground capitalize">
                                {detail.platformStaff
                                  ? `${detail.platformStaff.role.replace(/_/g, ' ')} (${detail.platformStaff.status})`
                                  : 'None'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-muted">Customer Profile</span>
                              <span className="font-medium text-foreground">
                                {detail.customerProfile
                                  ? detail.customerProfile.displayName
                                  : 'None'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-muted">Merchant Memberships</span>
                              <span className="font-medium text-foreground">
                                {detail.merchantMemberships.length > 0
                                  ? detail.merchantMemberships
                                      .map((m) => `${m.businessName} (${m.role})`)
                                      .join(', ')
                                  : 'None'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-muted">Mobility Partner</span>
                              <span className="font-medium text-foreground">
                                {detail.mobilityPartner
                                  ? `${detail.mobilityPartner.fullName} · ${detail.mobilityPartner.city} (${detail.mobilityPartner.verificationStatus})`
                                  : 'None'}
                              </span>
                            </div>
                          </Card.Content>
                        </Card>

                        <div className="flex justify-end gap-2">
                          <Button variant="outline" onPress={() => setTab('edit')}>
                            <AdminIcon name="edit" />
                            Edit Profile
                          </Button>
                          {detail.user.banned ? (
                            <Button variant="primary" onPress={() => void handleReactivate()}>
                              <AdminIcon name="userCheck" />
                              Reactivate Account
                            </Button>
                          ) : (
                            <Button variant="danger-soft" onPress={() => setSuspendOpen(true)}>
                              <AdminIcon name="ban" />
                              Suspend Account
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : null}

                    {tab === 'edit' ? (
                      <Form onSubmit={handleSaveProfile} className="flex flex-col gap-3.5">
                        <AppInput
                          name="editName"
                          label="Full Name"
                          isRequired
                          value={name}
                          onChange={setName}
                        />
                        <AppInput
                          name="editEmail"
                          type="email"
                          label="Email Address"
                          isRequired
                          value={email}
                          onChange={setEmail}
                        />
                        <AppInput
                          name="editPhone"
                          label="Phone Number"
                          placeholder="+919876543210"
                          value={phoneNumber}
                          onChange={setPhoneNumber}
                        />
                        <AppSelect
                          label="Primary Role"
                          value={role}
                          onChange={setRole}
                          options={ALL_USER_ROLE_OPTIONS}
                        />
                        {PLATFORM_ROLES_SET.has(role) ? (
                          <AppInput
                            name="editDepartment"
                            label="Staff Department"
                            placeholder="Operations"
                            value={department}
                            onChange={setDepartment}
                          />
                        ) : null}

                        <div className="flex flex-col gap-3 rounded-xl border border-border p-3.5">
                          <AppSwitch
                            label="Email Verified"
                            isSelected={emailVerified}
                            onChange={setEmailVerified}
                          />
                          <AppSwitch
                            label="Phone Verified"
                            isSelected={phoneNumberVerified}
                            onChange={setPhoneNumberVerified}
                          />
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                          <Button
                            type="button"
                            variant="outline"
                            onPress={() => setTab('overview')}
                          >
                            Cancel
                          </Button>
                          <AppButton type="submit" variant="primary" isPending={savingProfile}>
                            Save Changes
                          </AppButton>
                        </div>
                      </Form>
                    ) : null}

                    {tab === 'security' ? (
                      <div className="flex flex-col gap-5">
                        <Card className="rounded-2xl border border-border bg-surface p-4 shadow-none">
                          <Card.Header className="p-0 pb-2">
                            <Card.Title className="flex items-center gap-2 text-sm font-semibold">
                              <AdminIcon name="key" />
                              Set New Password
                            </Card.Title>
                            <Card.Description className="text-xs text-muted">
                              Immediately replaces credentials using Better Auth admin hashing.
                            </Card.Description>
                          </Card.Header>
                          <Card.Content className="p-0">
                            <Form onSubmit={handleSetPassword} className="flex flex-col gap-3">
                              <AppInput
                                name="newPassword"
                                type="password"
                                label="New Password"
                                placeholder="Minimum 8 characters"
                                isRequired
                                value={newPassword}
                                onChange={setNewPassword}
                              />
                              <div className="flex justify-end">
                                <AppButton
                                  type="submit"
                                  variant="primary"
                                  isPending={savingPassword}
                                >
                                  Update Password
                                </AppButton>
                              </div>
                            </Form>
                          </Card.Content>
                        </Card>

                        <Card className="rounded-2xl border border-border bg-surface p-4 shadow-none">
                          <Card.Header className="flex flex-row items-center justify-between p-0 pb-3">
                            <div>
                              <Card.Title className="text-sm font-semibold">
                                Active Sessions ({detail.sessions.length})
                              </Card.Title>
                              <Card.Description className="text-xs text-muted">
                                Terminate individual or all signed-in devices.
                              </Card.Description>
                            </div>
                            {detail.sessions.length > 0 ? (
                              <Button
                                size="sm"
                                variant="danger-soft"
                                isDisabled={revokingSessions}
                                onPress={() => void handleRevokeAllSessions()}
                              >
                                Revoke All
                              </Button>
                            ) : null}
                          </Card.Header>
                          <Card.Content className="p-0">
                            {detail.sessions.length === 0 ? (
                              <p className="text-xs text-muted">No active sessions found.</p>
                            ) : (
                              <div className="divide-y divide-separator">
                                {detail.sessions.map((s) => (
                                  <div
                                    key={s.id}
                                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-medium text-foreground">
                                        {s.userAgent || 'Unknown Device'}
                                      </p>
                                      <p className="text-[11px] text-muted">
                                        IP: {s.ipAddress || 'Unknown'} · Expires{' '}
                                        {formatDateTime(s.expiresAt)}
                                      </p>
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onPress={() => void handleRevokeSession(s.id)}
                                    >
                                      Revoke
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </Card.Content>
                        </Card>

                        <Card className="rounded-2xl border border-danger/30 bg-surface p-4 shadow-none">
                          <Card.Header className="p-0 pb-3">
                            <Card.Title className="flex items-center gap-2 text-sm font-semibold text-danger">
                              <AdminIcon name="alert" />
                              Admin Controls & Deletion
                            </Card.Title>
                            <Card.Description className="text-xs text-muted">
                              Impersonate this account for support debugging or permanently delete
                              it.
                            </Card.Description>
                          </Card.Header>
                          <Card.Content className="flex flex-wrap items-center justify-between gap-2 p-0">
                            <Button
                              size="sm"
                              variant="outline"
                              isDisabled={impersonating}
                              onPress={() => void handleImpersonate()}
                            >
                              <AdminIcon name="impersonate" />
                              Impersonate User
                            </Button>

                            <AlertDialog>
                              <AlertDialog.Trigger>
                                <Button size="sm" variant="danger-soft" isDisabled={deleting}>
                                  <AdminIcon name="userRemove" />
                                  Delete Account
                                </Button>
                              </AlertDialog.Trigger>
                              <AlertDialog.Backdrop>
                                <AlertDialog.Container>
                                  <AlertDialog.Dialog>
                                    <AlertDialog.Header>
                                      <AlertDialog.Icon status="danger" />
                                      <AlertDialog.Heading>
                                        Delete {detail.user.name}?
                                      </AlertDialog.Heading>
                                    </AlertDialog.Header>
                                    <AlertDialog.Body>
                                      This permanently deletes the Better Auth user, sessions, and
                                      linked access records. This action cannot be undone.
                                    </AlertDialog.Body>
                                    <AlertDialog.Footer>
                                      <Button slot="close" variant="outline">
                                        Cancel
                                      </Button>
                                      <Button
                                        slot="close"
                                        variant="danger"
                                        onPress={() => void handleDeleteUser()}
                                      >
                                        Delete Permanently
                                      </Button>
                                    </AlertDialog.Footer>
                                  </AlertDialog.Dialog>
                                </AlertDialog.Container>
                              </AlertDialog.Backdrop>
                            </AlertDialog>
                          </Card.Content>
                        </Card>
                      </div>
                    ) : null}

                    {tab === 'audit' ? (
                      <div className="flex flex-col gap-2">
                        {detail.auditLogs.length === 0 ? (
                          <p className="text-xs text-muted">No audit log events recorded yet.</p>
                        ) : (
                          detail.auditLogs.map((log) => (
                            <Surface
                              key={log.id}
                              variant="secondary"
                              className="flex items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5"
                            >
                              <div>
                                <p className="font-mono text-xs font-semibold text-foreground">
                                  {log.action}
                                </p>
                                <p className="text-[11px] text-muted">
                                  {formatDateTime(log.createdAt)}
                                </p>
                              </div>
                              {log.metadata ? (
                                <code className="rounded bg-surface px-2 py-0.5 text-[11px] text-muted">
                                  {JSON.stringify(log.metadata)}
                                </code>
                              ) : null}
                            </Surface>
                          ))
                        )}
                      </div>
                    ) : null}
                  </>
                ) : null}
              </Drawer.Body>
            </Drawer.Dialog>
          </Drawer.Content>
        </Drawer.Backdrop>
      </Drawer>

      <SuspendUserModal
        isOpen={suspendOpen}
        onOpenChange={setSuspendOpen}
        targetLabel={detail?.user.name || 'User'}
        onConfirm={async ({ reason, banExpiresInSeconds }) => {
          if (!userId) return;
          try {
            await adminApi.patch(`/admin/users/${userId}/status`, {
              banned: true,
              reason,
              banExpiresInSeconds,
            });
            appToast.success('User suspended', 'Account access suspended.');
            await Promise.all([loadDetail(userId), onUserUpdated()]);
          } catch (err) {
            appToast.danger(
              'Suspend failed',
              err instanceof Error ? err.message : 'Unable to suspend user.',
            );
          }
        }}
      />
    </>
  );
}
