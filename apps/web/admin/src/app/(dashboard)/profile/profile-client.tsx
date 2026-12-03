'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  Form,
  InputGroup,
  Modal,
  Separator,
  Skeleton,
  Surface,
  Tabs,
} from '@heroui/react';
import { getPlatformRolePermissions } from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import {
  AdminIcon,
  AppAvatar,
  AppButton,
  AppInput,
  AppSwitch,
  DeviceSessionsPanel,
  appToast,
  type SessionRow,
} from '@org/ui-web';
import { adminApi, adminAuthClient } from '../../../lib/auth';

type TabKey = 'overview' | 'security' | 'sessions' | 'access';

const MIN_PASSWORD_LENGTH = 8;

/* ---------------------------------------------------------------- helpers */

function getPasswordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!pw) return { score: 0, label: '' };
  let score = 0;
  if (pw.length >= MIN_PASSWORD_LENGTH) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];
  const s = Math.max(pw.length < MIN_PASSWORD_LENGTH ? 0 : 1, score) as 0 | 1 | 2 | 3 | 4;
  return { score: s, label: labels[s] };
}

const STRENGTH_BAR: Record<number, string> = {
  0: 'bg-danger',
  1: 'bg-danger',
  2: 'bg-warning',
  3: 'bg-success',
  4: 'bg-success',
};

/** Groups "orders:read", "orders.write" → { orders: [...] }. Unprefixed ones go to "general". */
function groupPermissions(perms: readonly string[]): [string, string[]][] {
  const map = new Map<string, string[]>();
  for (const p of perms) {
    const sep = p.search(/[:.]/);
    const group = sep > 0 ? p.slice(0, sep) : 'general';
    map.set(group, [...(map.get(group) ?? []), p]);
  }
  const entries = [...map.entries()];
  // oxlint-disable-next-line unicorn/no-array-sort
  entries.sort(([a], [b]) => a.localeCompare(b));
  return entries;
}

/* ------------------------------------------------------------ small pieces */

function StatTile({
  label,
  value,
  hint,
  onPress,
}: {
  label: string;
  value: string | number;
  hint?: string;
  onPress?: () => void;
}) {
  const body = (
    <>
      <span className="text-xs text-muted">{label}</span>
      <span className="text-2xl font-semibold tracking-tight text-foreground capitalize tabular-nums">
        {value}
      </span>
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </>
  );
  const cls = 'flex flex-col gap-1 rounded-2xl border border-border bg-surface p-4 text-left';
  return onPress ? (
    <Button
      variant="ghost"
      onPress={onPress}
      className="flex h-auto w-full flex-col items-start justify-start gap-1 rounded-2xl border border-border bg-surface p-4 text-left transition-colors hover:bg-surface-secondary"
    >
      {body}
    </Button>
  ) : (
    <Card className={`${cls} shadow-none`}>{body}</Card>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <span className="shrink-0 text-muted">{label}</span>
      <div className="flex min-w-0 items-center justify-end gap-2 text-right font-medium text-foreground">
        {children}
      </div>
    </div>
  );
}

function SectionTitle({
  icon,
  children,
}: {
  icon?: React.ComponentProps<typeof AdminIcon>['name'];
  children: React.ReactNode;
}) {
  return (
    <Card.Title className="flex items-center gap-2 text-base font-semibold">
      {icon ? <AdminIcon name={icon} /> : null}
      {children}
    </Card.Title>
  );
}

/* ------------------------------------------------------------------- main */

export function AdminProfileClient({
  initialIdentity,
  initialSessions,
}: {
  initialIdentity: AuthenticatedIdentity;
  initialSessions: SessionRow[] | null;
}) {
  const router = useRouter();
  const [identity, setIdentity] = useState<AuthenticatedIdentity>(initialIdentity);
  const [sessions, setSessions] = useState<SessionRow[] | null>(initialSessions);
  const [tab, setTab] = useState<TabKey>('overview');

  const savedName = identity.name || '';
  const savedImage = (identity as { image?: string | null }).image ?? '';

  const [name, setName] = useState(savedName);
  const [imageUrl, setImageUrl] = useState(savedImage);
  const [savedAvatar, setSavedAvatar] = useState(savedImage);
  const [editOpen, setEditOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
  const [savingPassword, setSavingPassword] = useState(false);

  const [copied, setCopied] = useState(false);
  const [permSearch, setPermSearch] = useState('');

  const loadSessions = useCallback(async () => {
    const data = await adminApi.get<SessionRow[]>('/devices/sessions');
    setSessions(data);
  }, []);

  useEffect(() => {
    void adminAuthClient.getSession().then((res) => {
      const sessionImg = (res.data?.user as { image?: string | null } | undefined)?.image;
      if (sessionImg) {
        setImageUrl(sessionImg);
        setSavedAvatar(sessionImg);
      }
      return res;
    });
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

  /* ---- derived ---- */
  const permissions = getPlatformRolePermissions(identity.platformStaff?.role);
  const staffRoleLabel = (identity.platformStaff?.role || identity.role || 'staff').replace(
    /_/g,
    ' ',
  );

  const profileDirty = name.trim() !== savedName || imageUrl.trim() !== savedAvatar;
  const strength = getPasswordStrength(newPassword);
  const passwordsMatch = confirmPassword.length === 0 || newPassword === confirmPassword;
  const passwordValid =
    currentPassword.length > 0 &&
    newPassword.length >= MIN_PASSWORD_LENGTH &&
    newPassword === confirmPassword;

  const groupedPermissions = useMemo(() => {
    const term = permSearch.trim().toLowerCase();
    const list = term ? permissions.filter((p) => p.toLowerCase().includes(term)) : permissions;
    return groupPermissions(list);
  }, [permissions, permSearch]);

  async function handleImageFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      appToast.danger('Invalid file', 'Please select an image file (PNG, JPG, or WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      appToast.danger('File too large', 'Choose an image smaller than 5 MB.');
      return;
    }

    setUploadingImage(true);
    try {
      const apiBase = process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3000';
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch(`${apiBase}/api/uploads/avatar`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'x-app-id': 'admin',
        },
        body: formData,
      });

      const payload = (await res.json()) as {
        success?: boolean;
        data?: { url: string; key: string; provider: string };
        error?: { message?: string };
      };

      if (!res.ok || !payload.success || !payload.data?.url) {
        throw new Error(payload.error?.message || 'Unable to upload image.');
      }

      setImageUrl(payload.data.url);
      appToast.success('Photo uploaded', 'Click Save changes to update your profile.');
    } catch (err) {
      appToast.danger(
        'Image upload failed',
        err instanceof Error ? err.message : 'Unable to upload image.',
      );
    } finally {
      setUploadingImage(false);
    }
  }

  /* ---- handlers ---- */
  async function handleUpdateProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const nextImage = imageUrl.trim();
      const res = await adminAuthClient.updateUser({
        name: name.trim(),
        image: nextImage || null,
      });
      if (res.error) {
        throw new Error(res.error.message || 'Unable to update profile.');
      }
      const freshMe = await adminApi.getMe();
      setIdentity(freshMe);
      setSavedAvatar(nextImage);
      setEditOpen(false);
      appToast.success('Profile saved', 'Your account details have been updated.');
      router.refresh();
    } catch (err) {
      appToast.danger(
        'Could not save profile',
        err instanceof Error ? err.message : 'Unable to update profile.',
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      appToast.danger('Passwords don’t match', 'Re-enter the new password in both fields.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await adminAuthClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions,
      });
      if (res.error) {
        throw new Error(res.error.message || 'Unable to change password.');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      appToast.success('Password updated', 'Use your new password the next time you sign in.');
      await loadSessions();
    } catch (err) {
      appToast.danger(
        'Could not update password',
        err instanceof Error ? err.message : 'Unable to change password.',
      );
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleSignOut() {
    await adminAuthClient.signOut();
    appToast.info('Signed out', 'Your admin session has been closed.');
    router.replace('/login');
  }

  async function handleCopyUserId() {
    try {
      await navigator.clipboard.writeText(identity.userId);
      setCopied(true);
      appToast.info('User ID copied', identity.userId);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      appToast.danger('Copy failed', 'Select the ID and copy it manually.');
    }
  }

  async function revokeSession(sessionId: string) {
    try {
      await adminApi.delete(`/devices/sessions/${sessionId}`);
      appToast.success('Session revoked', 'That device has been signed out.');
      await loadSessions();
    } catch (err) {
      appToast.danger(
        'Could not revoke session',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  }

  async function revokeOthers() {
    try {
      await adminApi.post('/devices/sessions/revoke-others');
      appToast.success('Other devices signed out', 'Only this device remains active.');
      await loadSessions();
    } catch (err) {
      appToast.danger(
        'Could not sign out other devices',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  }

  const sessionCount = sessions?.length ?? 0;
  const displayName = name.trim() || identity.name || identity.email;

  return (
    <div className="flex flex-col gap-6">
      {/* ============================ Header ============================ */}
      <Card className="overflow-hidden rounded-2xl border border-border bg-surface p-0 shadow-none">
        <div className="flex flex-col gap-5 bg-surface-secondary/50 px-5 py-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <AppAvatar
                name={displayName}
                src={imageUrl.trim() || undefined}
                color="accent"
                size="lg"
                className="h-20 w-20 rounded-2xl text-xl font-bold"
              />
              <span
                className="absolute -right-1 -bottom-1 h-4 w-4 rounded-full border-2 border-surface bg-success"
                role="img"
                aria-label="Account active"
              />
            </div>

            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-2xl font-semibold tracking-tight text-foreground">
                  {identity.name || identity.email}
                </h2>
                <Chip size="sm" variant="soft" color="accent">
                  <Chip.Label className="capitalize">{staffRoleLabel}</Chip.Label>
                </Chip>
              </div>
              <div className="flex flex-col gap-0.5 text-sm text-muted sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
                <span className="truncate">{identity.email}</span>
                {identity.phoneNumber ? (
                  <span className="flex items-center gap-1.5 tabular-nums">
                    {identity.phoneNumber}
                    <Chip
                      size="sm"
                      variant="soft"
                      color={identity.phoneNumberVerified ? 'success' : 'warning'}
                    >
                      <Chip.Label>
                        {identity.phoneNumberVerified ? 'Verified' : 'Unverified'}
                      </Chip.Label>
                    </Chip>
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onPress={() => void handleCopyUserId()}
              aria-label="Copy user ID"
            >
              <AdminIcon name={copied ? 'verified' : 'copy'} />
              <span className="font-mono text-xs">
                {copied ? 'Copied' : `${identity.userId.slice(0, 8)}...`}
              </span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onPress={() => {
                setName(savedName);
                setImageUrl(savedAvatar);
                setEditOpen(true);
              }}
            >
              <AdminIcon name="edit" />
              Edit profile
            </Button>
            <Button size="sm" variant="danger-soft" onPress={() => void handleSignOut()}>
              Sign out
            </Button>
          </div>
        </div>

        <Separator />

        {/* Scrollable on small screens so four tabs never wrap or clip */}
        <div className="overflow-x-auto px-3 py-2 sm:px-6">
          <Tabs
            selectedKey={tab}
            onSelectionChange={(k) => setTab(k as TabKey)}
            aria-label="Admin profile sections"
          >
            <Tabs.ListContainer>
              <Tabs.List>
                <Tabs.Tab id="overview">
                  Profile
                  <Tabs.Indicator />
                </Tabs.Tab>
                <Tabs.Tab id="security">
                  Security
                  <Tabs.Indicator />
                </Tabs.Tab>
                <Tabs.Tab id="sessions">
                  Sessions
                  <span className="ml-1.5 rounded-full bg-surface-secondary px-1.5 text-xs text-muted tabular-nums">
                    {sessions === null ? '…' : sessionCount}
                  </span>
                  <Tabs.Indicator />
                </Tabs.Tab>
                <Tabs.Tab id="access">
                  Permissions
                  <span className="ml-1.5 rounded-full bg-surface-secondary px-1.5 text-xs text-muted tabular-nums">
                    {permissions.length}
                  </span>
                  <Tabs.Indicator />
                </Tabs.Tab>
              </Tabs.List>
            </Tabs.ListContainer>
          </Tabs>
        </div>
      </Card>

      {/* ============================ Profile ============================ */}
      {tab === 'overview' ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile label="Role" value={staffRoleLabel} />
            <StatTile
              label="Department"
              value={identity.platformStaff?.department || 'Administration'}
            />
            <StatTile
              label="Active sessions"
              value={sessions === null ? '...' : sessionCount}
              hint="View devices"
              onPress={() => setTab('sessions')}
            />
            <StatTile
              label="Permissions"
              value={permissions.length}
              hint="View access"
              onPress={() => setTab('access')}
            />
          </div>

          <Card className="rounded-2xl border border-border bg-surface p-5 shadow-none">
            <Card.Header className="flex flex-row items-start justify-between gap-3 p-0 pb-4">
              <div>
                <SectionTitle>Account details</SectionTitle>
                <Card.Description className="text-xs text-muted">
                  Verification status and staff directory information.
                </Card.Description>
              </div>
              <Button
                size="sm"
                variant="outline"
                onPress={() => {
                  setName(savedName);
                  setImageUrl(savedAvatar);
                  setEditOpen(true);
                }}
              >
                <AdminIcon name="edit" />
                Edit profile
              </Button>
            </Card.Header>
            <Card.Content className="p-0 text-xs">
              <Surface
                variant="secondary"
                className="flex flex-col rounded-xl border border-border px-4 py-1"
              >
                <DetailRow label="Full name">
                  <span>{identity.name}</span>
                </DetailRow>
                <Separator />
                <DetailRow label="Email">
                  <span className="truncate">{identity.email}</span>
                </DetailRow>
                <Separator />
                <DetailRow label="Phone">
                  <span>{identity.phoneNumber || 'Not linked'}</span>
                  {identity.phoneNumber ? (
                    <Chip
                      size="sm"
                      variant="soft"
                      color={identity.phoneNumberVerified ? 'success' : 'warning'}
                    >
                      <Chip.Label>
                        {identity.phoneNumberVerified ? 'Verified' : 'Pending'}
                      </Chip.Label>
                    </Chip>
                  ) : null}
                </DetailRow>
                <Separator />
                <DetailRow label="Staff role">
                  <span className="capitalize">{staffRoleLabel}</span>
                </DetailRow>
                <Separator />
                <DetailRow label="Department">
                  <span>{identity.platformStaff?.department || 'Administration'}</span>
                </DetailRow>
                <Separator />
                <DetailRow label="User ID">
                  <span className="truncate font-mono text-[11px]">{identity.userId}</span>
                </DetailRow>
              </Surface>
            </Card.Content>
          </Card>

          <Modal isOpen={editOpen} onOpenChange={setEditOpen}>
            <Modal.Backdrop>
              <Modal.Container>
                <Modal.Dialog className="sm:max-w-md">
                  <Modal.CloseTrigger />
                  <Modal.Header>
                    <Modal.Heading>Edit profile</Modal.Heading>
                  </Modal.Header>
                  <Modal.Body>
                    <Form onSubmit={handleUpdateProfile} className="flex flex-col gap-4">
                      <div className="flex items-center gap-4 rounded-xl border border-border bg-surface-secondary/50 p-3.5">
                        <AppAvatar
                          name={name || identity.name || identity.email}
                          src={imageUrl.trim() || undefined}
                          color="accent"
                          size="lg"
                          className="h-14 w-14 shrink-0 rounded-2xl text-base font-bold"
                        />
                        <div className="flex flex-1 flex-col gap-2">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleImageFileChange(e)}
                            className="hidden"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              isDisabled={uploadingImage}
                              onPress={() => fileInputRef.current?.click()}
                            >
                              {uploadingImage ? 'Uploading...' : 'Upload photo'}
                            </Button>
                            {imageUrl ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onPress={() => setImageUrl('')}
                              >
                                Remove
                              </Button>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-muted">PNG, JPG, or WebP up to 5 MB.</p>
                        </div>
                      </div>

                      <AppInput
                        name="profileName"
                        label="Full name"
                        isRequired
                        value={name}
                        onChange={setName}
                      />

                      <div className="mt-1 flex justify-end gap-2">
                        <Button type="button" variant="outline" onPress={() => setEditOpen(false)}>
                          Cancel
                        </Button>
                        <AppButton
                          type="submit"
                          variant="primary"
                          isPending={savingProfile}
                          isDisabled={!profileDirty || !name.trim()}
                        >
                          Save changes
                        </AppButton>
                      </div>
                    </Form>
                  </Modal.Body>
                </Modal.Dialog>
              </Modal.Container>
            </Modal.Backdrop>
          </Modal>
        </>
      ) : null}

      {/* ============================ Security ============================ */}
      {tab === 'security' ? (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="rounded-2xl border border-border bg-surface p-5 shadow-none lg:col-span-3">
            <Card.Header className="p-0 pb-4">
              <SectionTitle icon="key">Change password</SectionTitle>
              <Card.Description className="text-xs text-muted">
                Enter your current password, then choose a new one of at least {MIN_PASSWORD_LENGTH}{' '}
                characters.
              </Card.Description>
            </Card.Header>
            <Card.Content className="p-0">
              <Form onSubmit={handleChangePassword} className="flex flex-col gap-4">
                <AppInput
                  name="currentPassword"
                  type="password"
                  label="Current password"
                  isRequired
                  value={currentPassword}
                  onChange={setCurrentPassword}
                />

                <div className="flex flex-col gap-2">
                  <AppInput
                    name="newPassword"
                    type="password"
                    label="New password"
                    placeholder={`Minimum ${MIN_PASSWORD_LENGTH} characters`}
                    isRequired
                    value={newPassword}
                    onChange={setNewPassword}
                  />
                  {newPassword ? (
                    <div className="flex items-center gap-3" aria-live="polite">
                      <div className="flex flex-1 gap-1" aria-hidden="true">
                        {[1, 2, 3, 4].map((i) => (
                          <span
                            key={i}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                              i <= strength.score ? STRENGTH_BAR[strength.score] : 'bg-border'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="w-16 text-right text-xs text-muted">{strength.label}</span>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <AppInput
                    name="confirmPassword"
                    type="password"
                    label="Confirm new password"
                    isRequired
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                  />
                  {!passwordsMatch ? (
                    <p className="text-xs text-danger" role="alert">
                      Passwords don’t match yet.
                    </p>
                  ) : null}
                </div>

                <div className="rounded-xl border border-border bg-surface-secondary/40 p-3.5">
                  <AppSwitch
                    label="Sign out all other devices after changing password"
                    isSelected={revokeOtherSessions}
                    onChange={setRevokeOtherSessions}
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <AppButton
                    type="submit"
                    variant="primary"
                    isPending={savingPassword}
                    isDisabled={!passwordValid}
                  >
                    Update password
                  </AppButton>
                </div>
              </Form>
            </Card.Content>
          </Card>

          <Card className="rounded-2xl border border-border bg-surface p-5 shadow-none lg:col-span-2">
            <Card.Header className="p-0 pb-3">
              <SectionTitle icon="shield">Session protection</SectionTitle>
            </Card.Header>
            <Card.Content className="flex flex-col gap-3 p-0 text-xs text-muted">
              <Surface
                variant="secondary"
                className="flex flex-col gap-2 rounded-xl border border-border p-4"
              >
                <div className="flex items-baseline justify-between">
                  <span>Devices signed in</span>
                  <span className="text-2xl font-semibold text-foreground tabular-nums">
                    {sessions === null ? '...' : sessionCount}
                  </span>
                </div>
                <Separator />
                <p className="leading-relaxed">
                  {revokeOtherSessions
                    ? 'Changing your password will immediately sign you out on every other browser and device.'
                    : 'Other devices will stay signed in after you change your password.'}
                </p>
              </Surface>
              <Button size="sm" variant="outline" onPress={() => setTab('sessions')}>
                Review signed-in devices
              </Button>
            </Card.Content>
          </Card>
        </div>
      ) : null}

      {/* ============================ Sessions ============================ */}
      {tab === 'sessions' ? (
        sessions === null ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : (
          <DeviceSessionsPanel
            sessions={sessions}
            onRevokeSession={revokeSession}
            onRevokeOtherSessions={revokeOthers}
          />
        )
      ) : null}

      {/* ============================ Permissions ============================ */}
      {tab === 'access' ? (
        <Card className="rounded-2xl border border-border bg-surface p-5 shadow-none">
          <Card.Header className="flex flex-col gap-3 p-0 pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1">
              <SectionTitle icon="verified">Platform permissions</SectionTitle>
              <Card.Description className="text-xs text-muted">
                {permissions.length} granted through your{' '}
                <span className="capitalize">{staffRoleLabel}</span> role.
              </Card.Description>
            </div>
            {permissions.length > 8 ? (
              <InputGroup variant="secondary" className="w-full sm:w-56">
                <InputGroup.Prefix>
                  <AdminIcon name="search" className="text-muted" />
                </InputGroup.Prefix>
                <InputGroup.Input
                  type="search"
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  placeholder="Filter permissions..."
                  aria-label="Filter permissions"
                />
              </InputGroup>
            ) : null}
          </Card.Header>
          <Card.Content className="p-0">
            {permissions.length === 0 ? (
              <EmptyState className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-10 text-center">
                <AdminIcon name="shield" className="size-6 text-muted" />
                <div className="flex flex-col gap-0.5">
                  <p className="text-sm font-medium text-foreground">No permissions assigned</p>
                  <p className="text-xs text-muted">Ask a super admin to update your role.</p>
                </div>
              </EmptyState>
            ) : groupedPermissions.length === 0 ? (
              <EmptyState className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                <AdminIcon name="search" className="size-5 text-muted" />
                <p className="text-xs text-muted">
                  No permissions match &ldquo;{permSearch}&rdquo;.
                </p>
              </EmptyState>
            ) : (
              <div className="flex flex-col gap-5">
                {groupedPermissions.map(([group, perms]) => (
                  <section key={group} className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-medium text-foreground capitalize">
                        {group.replace(/[_-]/g, ' ')}
                      </h3>
                      <span className="text-xs text-muted tabular-nums">{perms.length}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {perms.map((perm) => (
                        <Chip key={perm} size="sm" variant="soft" color="default">
                          <Chip.Label className="font-mono text-[11px]">{perm}</Chip.Label>
                        </Chip>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </Card.Content>
        </Card>
      ) : null}
    </div>
  );
}
