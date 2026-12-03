'use client';

import type { ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@heroui/react';
import type { AuthenticatedIdentity } from '@org/types';
import { AdminIcon, AdminSidebarShell, appToast, type AdminSidebarNavGroup } from '@org/ui-web';
import { adminAuthClient } from '../lib/auth';

const ADMIN_NAV_GROUPS: AdminSidebarNavGroup[] = [
  {
    title: 'Overview',
    items: [
      {
        href: '/',
        label: 'Analytics',
        icon: 'analytics',
        matchPrefixes: ['/dashboard'],
      },
    ],
  },
  {
    title: 'Management',
    items: [
      { href: '/users', label: 'Users', icon: 'users' },
      { href: '/merchants', label: 'Merchants & Chefs', icon: 'merchants' },
      { href: '/partners', label: 'Mobility Partners', icon: 'partners' },
      { href: '/orders', label: 'Orders & Rides', icon: 'orders' },
    ],
  },
  {
    title: 'System',
    items: [
      { href: '/profile', label: 'My Profile', icon: 'customers' },
      { href: '/settings', label: 'Settings & Plans', icon: 'settings' },
      { href: '/devices', label: 'Devices & Sessions', icon: 'devices' },
    ],
  },
];

const ROUTE_META: Array<{ match: (path: string) => boolean; title: string; description: string }> =
  [
    {
      match: (path) => path === '/' || path.startsWith('/dashboard'),
      title: 'Analytics',
      description: 'Real-time marketplace, kitchen, and mobility operations summary.',
    },
    {
      match: (path) => path.startsWith('/users'),
      title: 'Users & Staff',
      description: 'Manage accounts, permissions, and invite platform administrators.',
    },
    {
      match: (path) => path.startsWith('/merchants'),
      title: 'Merchants & Home Chefs',
      description: 'Review onboarding applications, approvals, and store discovery status.',
    },
    {
      match: (path) => path.startsWith('/partners'),
      title: 'Mobility Partners',
      description: 'Verify fleet drivers, capabilities, vehicles, and active partner status.',
    },
    {
      match: (path) => path.startsWith('/orders'),
      title: 'Orders & Rides',
      description: 'Monitor live marketplace orders and ride requests across zones.',
    },
    {
      match: (path) => path.startsWith('/settings'),
      title: 'Settings & Plans',
      description: 'Configure platform policies, merchant plans, and ride vehicle categories.',
    },
    {
      match: (path) => path.startsWith('/devices'),
      title: 'Devices & Sessions',
      description: 'Inspect and revoke active signed-in administrator sessions.',
    },
    {
      match: (path) => path.startsWith('/profile'),
      title: 'My Profile',
      description: 'View and update your staff account, credentials, and active sessions.',
    },
  ];

export function AdminConsoleShell({
  identity,
  children,
}: {
  identity: AuthenticatedIdentity;
  children: ReactNode;
}) {
  const pathname = usePathname() || '/';
  const router = useRouter();

  const meta = ROUTE_META.find((entry) => entry.match(pathname)) ?? {
    title: 'AllGo QAdmin',
    description: 'Centralized platform administration.',
  };

  async function handleSignOut() {
    await adminAuthClient.signOut();
    appToast.info('Signed out', 'Your admin session has been closed.');
    router.replace('/login');
  }

  return (
    <AdminSidebarShell
      appName="AllGo QAdmin"
      brandSubtitle="Platform Console"
      badgeText={identity.platformStaff?.role || 'staff'}
      userName={identity.name}
      userEmail={identity.email}
      profileHref="/profile"
      currentPath={pathname}
      groups={ADMIN_NAV_GROUPS}
      pageTitle={meta.title}
      pageDescription={meta.description}
      headerActions={
        <Button size="sm" variant="outline" onPress={() => router.refresh()}>
          <AdminIcon name="refresh" />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      }
      onSignOut={handleSignOut}
    >
      {children}
    </AdminSidebarShell>
  );
}
