'use client';

import { OAuthProviderIcon } from '@/components/auth';
import { AdminDataView } from '@/components/common/AdminDataView';
import {
  API_BASE,
  type AppAuthSettings,
  type AuthProviderConfig,
  type AuthSettings,
  authSettingsApi,
} from '@/data/api';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  HugeiconsIcon,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Switch,
  toast,
} from '@allgo/ui';
import {
  Add01Icon,
  Copy01Icon,
  Delete02Icon,
  MoreVerticalIcon,
  Settings01Icon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import type { ColumnDef } from '@tanstack/react-table';
import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

const PROVIDER_STATUS_ITEMS = {
  ALL: 'All Providers',
  ENABLED: 'Enabled Only',
  DISABLED: 'Disabled Only',
};

const TWO_FACTOR_POLICY_ITEMS = {
  DISABLED: 'Disabled',
  OPTIONAL: 'Optional (User Choice)',
  REQUIRED_FOR_ADMINS: 'Required for Admins',
  REQUIRED_FOR_ALL: 'Required for All Users',
};

const APP_2FA_FILTER_ITEMS = {
  ALL: 'All 2FA Policies',
  DISABLED: 'Disabled',
  OPTIONAL: 'Optional',
  REQUIRED_FOR_ADMINS: 'Required for Admins',
  REQUIRED_FOR_ALL: 'Required for All',
};

export default function AuthSettingsPage() {
  const [activeTab, setActiveTab] = useState<'providers' | 'methods' | 'apps'>('providers');
  const [settings, setSettings] = useState<AuthSettings | null>(null);
  const [appSettings, setAppSettings] = useState<AppAuthSettings[]>([]);
  const [providers, setProviders] = useState<AuthProviderConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Filters
  const [providerStatusFilter, setProviderStatusFilter] = useState('ALL');
  const [app2faFilter, setApp2faFilter] = useState('ALL');

  // Detail Sheets
  const [inspectProvider, setInspectProvider] = useState<AuthProviderConfig | null>(null);
  const [inspectApp, setInspectApp] = useState<AppAuthSettings | null>(null);

  // Provider toggle options modal
  const [editingProvider, setEditingProvider] = useState<AuthProviderConfig | null>(null);
  const [providerAutoLink, setProviderAutoLink] = useState(true);
  const [providerAllowSignup, setProviderAllowSignup] = useState(true);

  // Add custom provider modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSlug, setNewSlug] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newAuthUrl, setNewAuthUrl] = useState('');
  const [newTokenUrl, setNewTokenUrl] = useState('');
  const [newUserinfoUrl, setNewUserinfoUrl] = useState('');
  const [newScopes, setNewScopes] = useState('openid email profile');

  const notify = useMemo(
    () => ({
      success: (title: string, description?: string) =>
        toast.add({ title, description, type: 'success', timeout: 3500 }),
      error: (title: string, description?: string) =>
        toast.add({ title, description, type: 'error', timeout: 5000 }),
    }),
    [],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [s, p, a] = await Promise.all([
        authSettingsApi.getSettings(),
        authSettingsApi.listProviders(),
        authSettingsApi.listAppSettings().catch(() => ({ apps: [] })),
      ]);
      setSettings(s);
      setProviders(p.providers || []);
      setAppSettings(a.apps || []);
    } catch (err: unknown) {
      notify.error('Failed to load settings', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleToggleSetting = async (key: keyof AuthSettings, value: boolean | number | string) => {
    if (!settings) return;
    setSaving(true);
    try {
      const updated = await authSettingsApi.updateSettings({ [key]: value });
      setSettings(updated);
      notify.success('Policy updated', 'Authentication settings have been saved.');
    } catch (err: unknown) {
      notify.error('Failed to update setting', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateAppSetting = useCallback(
    async (appId: string, patch: Partial<AppAuthSettings>) => {
      setSaving(true);
      try {
        const updated = await authSettingsApi.updateAppSettings(appId, patch);
        setAppSettings((prev) => prev.map((a) => (a.appId === appId ? updated : a)));
        setInspectApp((prev) => (prev?.appId === appId ? updated : prev));
        notify.success('App policy updated', `Updated authentication settings for ${appId}.`);
      } catch (err: unknown) {
        notify.error('Failed to update app policy', err instanceof Error ? err.message : undefined);
      } finally {
        setSaving(false);
      }
    },
    [notify],
  );

  const handleToggleProvider = useCallback(
    async (provider: AuthProviderConfig, enabled: boolean) => {
      setSaving(true);
      try {
        const updated = await authSettingsApi.updateProvider(provider.slug, { enabled });
        setProviders((prev) => prev.map((p) => (p.slug === provider.slug ? updated : p)));
        setInspectProvider((prev) => (prev?.slug === provider.slug ? updated : prev));
        notify.success(
          `${provider.displayName} ${enabled ? 'enabled' : 'disabled'}`,
          enabled
            ? 'Provider is now active on the login screen.'
            : 'Provider has been hidden from login.',
        );
      } catch (err: unknown) {
        notify.error('Failed to update provider', err instanceof Error ? err.message : undefined);
      } finally {
        setSaving(false);
      }
    },
    [notify],
  );

  const openProviderOptions = useCallback((p: AuthProviderConfig) => {
    setEditingProvider(p);
    setProviderAutoLink(p.autoLink);
    setProviderAllowSignup(p.allowSignup);
  }, []);

  const handleSaveProviderOptions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProvider) return;
    setSaving(true);
    try {
      const updated = await authSettingsApi.updateProvider(editingProvider.slug, {
        autoLink: providerAutoLink,
        allowSignup: providerAllowSignup,
      });
      setProviders((prev) => prev.map((p) => (p.slug === editingProvider.slug ? updated : p)));
      setInspectProvider((prev) => (prev?.slug === editingProvider.slug ? updated : prev));
      setEditingProvider(null);
      notify.success(`${updated.displayName} options saved`);
    } catch (err: unknown) {
      notify.error('Failed to save options', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustomProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await authSettingsApi.createProvider({
        slug: newSlug.trim().toLowerCase(),
        displayName: newDisplayName.trim(),
        providerType: 'OAUTH2',
        enabled: true,
        authorizationUrl: newAuthUrl.trim(),
        tokenUrl: newTokenUrl.trim(),
        userinfoUrl: newUserinfoUrl.trim(),
        scopes: newScopes.trim(),
      });
      setProviders((prev) => [...prev, created]);
      setShowAddModal(false);
      setNewSlug('');
      setNewDisplayName('');
      setNewAuthUrl('');
      setNewTokenUrl('');
      setNewUserinfoUrl('');
      notify.success(
        `Provider '${created.displayName}' added`,
        'Enter OAuth credentials via your server environment variables.',
      );
    } catch (err: unknown) {
      notify.error('Failed to add provider', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProvider = useCallback(
    async (slug: string, name: string) => {
      setSaving(true);
      try {
        await authSettingsApi.deleteProvider(slug);
        setProviders((prev) => prev.filter((p) => p.slug !== slug));
        setInspectProvider(null);
        notify.success(`Provider '${name}' removed`);
      } catch (err: unknown) {
        notify.error('Failed to remove provider', err instanceof Error ? err.message : undefined);
      } finally {
        setSaving(false);
      }
    },
    [notify],
  );

  const copyCallbackUrl = useCallback(
    async (slug: string) => {
      const url = `${API_BASE}/v1/auth/oauth/${slug}/callback`;
      try {
        await navigator.clipboard.writeText(url);
        notify.success('Copied!', url);
      } catch {
        notify.error('Copy failed', 'Please copy the URL manually.');
      }
    },
    [notify],
  );

  const filteredProviders = useMemo(
    () =>
      providers.filter((p) => {
        if (providerStatusFilter === 'ENABLED' && !p.enabled) return false;
        if (providerStatusFilter === 'DISABLED' && p.enabled) return false;
        return true;
      }),
    [providers, providerStatusFilter],
  );

  const filteredApps = useMemo(
    () =>
      appSettings.filter((app) => {
        if (app2faFilter !== 'ALL' && app.twoFactorPolicy !== app2faFilter) return false;
        return true;
      }),
    [appSettings, app2faFilter],
  );

  const providerColumns = useMemo<ColumnDef<AuthProviderConfig>[]>(
    () => [
      {
        accessorKey: 'displayName',
        header: 'Provider',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-2.5">
              <OAuthProviderIcon slug={p.slug} className="size-4 shrink-0" />
              <div>
                <div className="font-semibold text-foreground">{p.displayName}</div>
                <div className="text-xs text-muted-foreground font-mono">{p.slug}</div>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'providerType',
        header: 'Protocol',
        cell: ({ row }) => (
          <Badge variant="outline" className="text-[11px]">
            {row.original.providerType}
          </Badge>
        ),
      },
      {
        id: 'credentials',
        header: 'Credentials & Policies',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex gap-1.5 flex-wrap">
              <Badge variant={p.clientId ? 'secondary' : 'outline'} className="text-[10px]">
                {p.clientId ? 'Credentials Set' : 'No Credentials'}
              </Badge>
              {p.autoLink && (
                <Badge variant="secondary" className="text-[10px]">
                  Auto-Link
                </Badge>
              )}
              {p.allowSignup && (
                <Badge variant="secondary" className="text-[10px]">
                  Sign-up Allowed
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'enabled',
        header: 'Status',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-2">
              <Switch
                checked={p.enabled}
                disabled={saving}
                onCheckedChange={(checked) => void handleToggleProvider(p, checked)}
              />
              <Badge variant={p.enabled ? 'default' : 'secondary'}>
                {p.enabled ? 'ACTIVE' : 'DISABLED'}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => {
          const p = row.original;
          const isBuiltIn = ['google', 'github', 'apple', 'microsoft'].includes(p.slug);
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setInspectProvider(p)}
              >
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
                <span>View</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                  <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-4" />
                  <span className="sr-only">Provider actions</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setInspectProvider(p)}>
                    <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-4" />
                    Inspect Provider
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void copyCallbackUrl(p.slug)}>
                    <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-4" />
                    Copy Callback URL
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openProviderOptions(p)}>
                    <HugeiconsIcon icon={Settings01Icon} strokeWidth={2} className="size-4" />
                    Provider Options
                  </DropdownMenuItem>
                  {!isBuiltIn && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => void handleDeleteProvider(p.slug, p.displayName)}
                      >
                        <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} className="size-4" />
                        Delete Provider
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [saving, handleToggleProvider, copyCallbackUrl, openProviderOptions, handleDeleteProvider],
  );

  const appColumns = useMemo<ColumnDef<AppAuthSettings>[]>(
    () => [
      {
        accessorKey: 'displayName',
        header: 'Application',
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-foreground">{row.original.displayName}</div>
            <div className="text-xs text-muted-foreground font-mono">{row.original.appId}</div>
          </div>
        ),
      },
      {
        id: 'channels',
        header: 'Channels & Login Modes',
        cell: ({ row }) => {
          const app = row.original;
          return (
            <div className="flex flex-wrap gap-1">
              {app.phoneEnabled && <Badge variant="secondary">Phone</Badge>}
              {app.emailEnabled && <Badge variant="secondary">Email</Badge>}
              {app.passwordEnabled && <Badge variant="outline">Password</Badge>}
              {app.otpEnabled && <Badge variant="outline">OTP</Badge>}
              {app.oauthEnabled && <Badge variant="outline">OAuth</Badge>}
            </div>
          );
        },
      },
      {
        accessorKey: 'allowSelfSignup',
        header: 'Self-Signup',
        cell: ({ row }) => (
          <Badge variant={row.original.allowSelfSignup ? 'default' : 'secondary'}>
            {row.original.allowSelfSignup ? 'ALLOWED' : 'INVITE ONLY'}
          </Badge>
        ),
      },
      {
        accessorKey: 'twoFactorPolicy',
        header: '2FA Policy',
        cell: ({ row }) => (
          <Badge variant="outline" className="font-mono text-[11px]">
            {row.original.twoFactorPolicy}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setInspectApp(row.original)}
            >
              <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
              <span>Configure</span>
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <AdminDataView<any>
      title="Authentication & OAuth Manager"
      subtitle="Control login methods, provider toggles, account linking policies, and per-app session limits."
      onRefresh={() => void loadData()}
      refreshLabel="Refresh Policies"
      headerActions={
        <Button size="sm" onClick={() => setShowAddModal(true)} className="gap-1.5">
          <HugeiconsIcon icon={Add01Icon} strokeWidth={2} className="size-4" />
          <span>Add Custom Provider</span>
        </Button>
      }
      activeTab={activeTab}
      onTabChange={(v) => setActiveTab(v as any)}
      tabs={[
        {
          value: 'providers',
          label: 'OAuth & Social Providers',
          count: providers.length,
          data: filteredProviders,
          columns: providerColumns,
          loading,
          emptyMessage: 'No OAuth providers configured.',
          itemLabel: 'providers',
          searchPlaceholder: 'Search provider name or slug...',
          searchPredicate: (p, q) =>
            p.displayName.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q),
          filters: [
            {
              key: 'status',
              value: providerStatusFilter,
              items: PROVIDER_STATUS_ITEMS,
              onChange: (v) => setProviderStatusFilter(v || 'ALL'),
              placeholder: 'All Providers',
              widthClassName: 'w-full sm:w-[170px]',
            },
          ],
        },
        {
          value: 'apps',
          label: 'Per-App Policies',
          count: appSettings.length,
          data: filteredApps,
          columns: appColumns,
          loading,
          emptyMessage: 'No per-app authentication policies found.',
          itemLabel: 'apps',
          searchPlaceholder: 'Search app name or appId...',
          searchPredicate: (a, q) =>
            a.displayName.toLowerCase().includes(q) || a.appId.toLowerCase().includes(q),
          filters: [
            {
              key: 'twoFactor',
              value: app2faFilter,
              items: APP_2FA_FILTER_ITEMS,
              onChange: (v) => setApp2faFilter(v || 'ALL'),
              placeholder: 'All 2FA Policies',
              widthClassName: 'w-full sm:w-[190px]',
            },
          ],
        },
        {
          value: 'methods',
          label: 'Global Auth Policies',
          render: () =>
            settings ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Sign-In Methods</CardTitle>
                    <CardDescription>
                      Control which authentication methods appear on login screens
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Phone Number + SMS OTP</p>
                        <p className="text-xs text-muted-foreground">
                          Indian E.164 +91 OTP verification
                        </p>
                      </div>
                      <Switch
                        checked={settings.phoneOtpEnabled}
                        disabled={saving}
                        onCheckedChange={(v) => void handleToggleSetting('phoneOtpEnabled', v)}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Email &amp; Password</p>
                        <p className="text-xs text-muted-foreground">
                          Scrypt-hashed password authentication
                        </p>
                      </div>
                      <Switch
                        checked={settings.emailPasswordEnabled}
                        disabled={saving}
                        onCheckedChange={(v) => void handleToggleSetting('emailPasswordEnabled', v)}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Email OTP (Passwordless)</p>
                        <p className="text-xs text-muted-foreground">
                          6-digit verification code sent to email
                        </p>
                      </div>
                      <Switch
                        checked={settings.emailOtpEnabled}
                        disabled={saving}
                        onCheckedChange={(v) => void handleToggleSetting('emailOtpEnabled', v)}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">OAuth / Social Sign-In</p>
                        <p className="text-xs text-muted-foreground">
                          Allow login via enabled OAuth providers
                        </p>
                      </div>
                      <Switch
                        checked={settings.oauthEnabled}
                        disabled={saving}
                        onCheckedChange={(v) => void handleToggleSetting('oauthEnabled', v)}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Account &amp; Session Policies</CardTitle>
                    <CardDescription>
                      Registration rules, identity linking, and device caps
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Allow Self-Registration</p>
                        <p className="text-xs text-muted-foreground">
                          Permit new users to sign up automatically
                        </p>
                      </div>
                      <Switch
                        checked={settings.allowSelfSignup}
                        disabled={saving}
                        onCheckedChange={(v) => void handleToggleSetting('allowSelfSignup', v)}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Auto-Link Verified Accounts</p>
                        <p className="text-xs text-muted-foreground">
                          Merge OAuth logins matching verified email
                        </p>
                      </div>
                      <Switch
                        checked={settings.autoLinkVerifiedAccounts}
                        disabled={saving}
                        onCheckedChange={(v) =>
                          void handleToggleSetting('autoLinkVerifiedAccounts', v)
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium">Two-Factor Policy</p>
                        <p className="text-xs text-muted-foreground">
                          TOTP authenticator &amp; backup code enforcement
                        </p>
                      </div>
                      <Select
                        value={settings.twoFactorPolicy || 'OPTIONAL'}
                        items={TWO_FACTOR_POLICY_ITEMS}
                        disabled={saving}
                        onValueChange={(value) => {
                          if (value) void handleToggleSetting('twoFactorPolicy', value);
                        }}
                      >
                        <SelectTrigger
                          aria-label="Two-Factor Authentication Policy"
                          className="w-[210px] text-xs"
                        >
                          <SelectValue placeholder="Select policy" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="DISABLED">Disabled</SelectItem>
                          <SelectItem value="OPTIONAL">Optional (User Choice)</SelectItem>
                          <SelectItem value="REQUIRED_FOR_ADMINS">Required for Admins</SelectItem>
                          <SelectItem value="REQUIRED_FOR_ALL">Required for All Users</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium">Max Devices Per User</p>
                        <p className="text-xs text-muted-foreground">
                          Concurrent active device sessions
                        </p>
                      </div>
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        className="w-24"
                        value={settings.maxDevicesPerUser}
                        onChange={(e) =>
                          void handleToggleSetting('maxDevicesPerUser', Number(e.target.value) || 5)
                        }
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <div className="p-8 text-center text-sm text-muted-foreground">
                Loading global policies...
              </div>
            ),
        },
      ]}
    >
      {/* Provider Detail Sheet */}
      <Sheet
        open={Boolean(inspectProvider)}
        onOpenChange={(open) => !open && setInspectProvider(null)}
      >
        <SheetContent side="right" className="sm:max-w-lg overflow-y-auto">
          {inspectProvider && (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <OAuthProviderIcon slug={inspectProvider.slug} className="size-5" />
                  {inspectProvider.displayName}
                </SheetTitle>
                <SheetDescription>
                  Slug: <span className="font-mono">{inspectProvider.slug}</span> • Protocol:{' '}
                  {inspectProvider.providerType}
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-5 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Provider Status</span>
                  <Badge variant={inspectProvider.enabled ? 'default' : 'secondary'}>
                    {inspectProvider.enabled ? 'ACTIVE' : 'DISABLED'}
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs text-muted-foreground">Callback URL</div>
                  <div className="flex items-center justify-between gap-2 bg-muted/50 px-3 py-2 rounded-lg border border-border">
                    <span className="truncate font-mono text-xs">
                      {API_BASE}/v1/auth/oauth/{inspectProvider.slug}/callback
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void copyCallbackUrl(inspectProvider.slug)}
                    >
                      <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-3.5" />
                    </Button>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Credentials</div>
                    <div className="font-medium mt-0.5">
                      {inspectProvider.clientId ? 'Configured via Env' : 'Not Configured'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Auto-Link Verified Email</div>
                    <div className="font-medium mt-0.5">
                      {inspectProvider.autoLink ? 'Enabled' : 'Disabled'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Allow New Sign-ups</div>
                    <div className="font-medium mt-0.5">
                      {inspectProvider.allowSignup ? 'Allowed' : 'Blocked'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Scopes</div>
                    <div className="font-mono text-xs mt-0.5">
                      {inspectProvider.scopes || 'openid email profile'}
                    </div>
                  </div>
                </div>
              </div>
              <SheetFooter className="border-t border-border mt-6 pt-4">
                <Button onClick={() => openProviderOptions(inspectProvider)}>
                  Edit Provider Options
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Per-App Policy Sheet */}
      <Sheet open={Boolean(inspectApp)} onOpenChange={(open) => !open && setInspectApp(null)}>
        <SheetContent side="right" className="sm:max-w-lg overflow-y-auto">
          {inspectApp && (
            <>
              <SheetHeader>
                <SheetTitle>{inspectApp.displayName}</SheetTitle>
                <SheetDescription>
                  App ID: <span className="font-mono">{inspectApp.appId}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-5 text-sm">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                    <span>Phone</span>
                    <Switch
                      checked={inspectApp.phoneEnabled}
                      disabled={saving}
                      onCheckedChange={(v) =>
                        void handleUpdateAppSetting(inspectApp.appId, { phoneEnabled: v })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                    <span>Email</span>
                    <Switch
                      checked={inspectApp.emailEnabled}
                      disabled={saving}
                      onCheckedChange={(v) =>
                        void handleUpdateAppSetting(inspectApp.appId, { emailEnabled: v })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                    <span>Password</span>
                    <Switch
                      checked={inspectApp.passwordEnabled}
                      disabled={saving}
                      onCheckedChange={(v) =>
                        void handleUpdateAppSetting(inspectApp.appId, { passwordEnabled: v })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                    <span>OTP Login</span>
                    <Switch
                      checked={inspectApp.otpEnabled}
                      disabled={saving}
                      onCheckedChange={(v) =>
                        void handleUpdateAppSetting(inspectApp.appId, { otpEnabled: v })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                    <span>OAuth / Google</span>
                    <Switch
                      checked={inspectApp.oauthEnabled}
                      disabled={saving}
                      onCheckedChange={(v) =>
                        void handleUpdateAppSetting(inspectApp.appId, { oauthEnabled: v })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                    <span>Self-Signup</span>
                    <Switch
                      checked={inspectApp.allowSelfSignup}
                      disabled={saving}
                      onCheckedChange={(v) =>
                        void handleUpdateAppSetting(inspectApp.appId, { allowSelfSignup: v })
                      }
                    />
                  </label>
                </div>

                <Separator />

                <div className="space-y-2">
                  <Label className="text-xs font-medium">Two-Factor Policy</Label>
                  <Select
                    value={inspectApp.twoFactorPolicy}
                    items={TWO_FACTOR_POLICY_ITEMS}
                    disabled={saving}
                    onValueChange={(value) => {
                      if (value) {
                        void handleUpdateAppSetting(inspectApp.appId, {
                          twoFactorPolicy: value as AppAuthSettings['twoFactorPolicy'],
                        });
                      }
                    }}
                  >
                    <SelectTrigger className="w-full text-xs">
                      <SelectValue placeholder="Select policy" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DISABLED">Disabled</SelectItem>
                      <SelectItem value="OPTIONAL">Optional</SelectItem>
                      <SelectItem value="REQUIRED_FOR_ADMINS">Required for Admins</SelectItem>
                      <SelectItem value="REQUIRED_FOR_ALL">Required for All</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-medium">Allowed Two-Step Methods</Label>
                  <div className="flex flex-wrap gap-2">
                    {(['totp', 'phone_otp', 'email_otp'] as const).map((method) => {
                      const active = (inspectApp.twoStepMethods || []).includes(method);
                      return (
                        <Button
                          key={method}
                          type="button"
                          size="sm"
                          variant={active ? 'default' : 'outline'}
                          disabled={saving}
                          onClick={() => {
                            const current = inspectApp.twoStepMethods || [];
                            const next = active
                              ? current.filter((m) => m !== method)
                              : [...current, method];
                            void handleUpdateAppSetting(inspectApp.appId, {
                              twoStepMethods: next.length > 0 ? next : ['totp'],
                            });
                          }}
                          className="h-7 text-xs"
                        >
                          {method === 'totp'
                            ? 'Authenticator (TOTP)'
                            : method === 'phone_otp'
                              ? 'Phone OTP'
                              : 'Email OTP'}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Provider Options Dialog */}
      <Dialog open={!!editingProvider} onOpenChange={(open) => !open && setEditingProvider(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editingProvider && (
                <OAuthProviderIcon slug={editingProvider.slug} className="size-4" />
              )}
              {editingProvider?.displayName} Options
            </DialogTitle>
            <DialogDescription>
              Toggle linking and registration behaviour for this provider. OAuth credentials are set
              via server environment variables.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProviderOptions} className="space-y-4 pt-1">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-medium">Auto-link verified emails</Label>
                <p className="text-xs text-muted-foreground">
                  Merge with an existing account that shares the same verified email
                </p>
              </div>
              <Switch checked={providerAutoLink} onCheckedChange={setProviderAutoLink} />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-medium">Allow new user sign-up</Label>
                <p className="text-xs text-muted-foreground">
                  Let first-time OAuth users create a new account automatically
                </p>
              </div>
              <Switch checked={providerAllowSignup} onCheckedChange={setProviderAllowSignup} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingProvider(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Options'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Custom Provider Dialog */}
      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Custom OAuth 2.0 / OIDC Provider</DialogTitle>
            <DialogDescription>
              Register an enterprise SSO or custom OAuth provider. Enter the OAuth endpoints —
              credentials are added via API server environment variables.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCustomProvider} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Slug</Label>
                <Input
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value)}
                  placeholder="okta-corp"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Display Name</Label>
                <Input
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="Okta Corporate"
                  required
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Authorization URL</Label>
              <Input value={newAuthUrl} onChange={(e) => setNewAuthUrl(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>Token URL</Label>
              <Input
                value={newTokenUrl}
                onChange={(e) => setNewTokenUrl(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>UserInfo URL</Label>
              <Input
                value={newUserinfoUrl}
                onChange={(e) => setNewUserinfoUrl(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Scopes</Label>
              <Input value={newScopes} onChange={(e) => setNewScopes(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Adding…' : 'Add Provider'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AdminDataView>
  );
}
