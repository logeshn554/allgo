'use client';

import { useState, type ReactNode } from 'react';
import { Button, Chip, Drawer, Link, Separator } from '@heroui/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Alert02Icon,
  Analytics01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Car01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Copy01Icon,
  DashboardSquare01Icon,
  Delete02Icon,
  Edit02Icon,
  FilterIcon,
  Key01Icon,
  LaptopIcon,
  Logout01Icon,
  Menu01Icon,
  PlusSignIcon,
  RefreshIcon,
  Search01Icon,
  Settings01Icon,
  Shield01Icon,
  ShieldBanIcon,
  ShoppingBag01Icon,
  SidebarLeftIcon,
  Store01Icon,
  UserBlock01Icon,
  UserCheck01Icon,
  UserGroupIcon,
  UserMultipleIcon,
  UserRemove01Icon,
  UserSwitchIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import { cn } from '../utils';
import { renderNextLink } from './auth/auth-phone-input';
import { AppAvatar } from './tables/app-data-display';
import { ThemeSwitch } from './theme-switch';

export type AdminNavIconName =
  | 'analytics'
  | 'dashboard'
  | 'users'
  | 'customers'
  | 'merchants'
  | 'partners'
  | 'orders'
  | 'settings'
  | 'devices'
  | 'shield'
  | 'verified'
  | 'refresh'
  | 'plus'
  | 'search'
  | 'arrowRight'
  | 'arrowLeft'
  | 'copy'
  | 'edit'
  | 'view'
  | 'delete'
  | 'filter'
  | 'ban'
  | 'userBlock'
  | 'userCheck'
  | 'userRemove'
  | 'clock'
  | 'key'
  | 'alert'
  | 'impersonate';

const ADMIN_ICON_MAP = {
  analytics: Analytics01Icon,
  dashboard: DashboardSquare01Icon,
  users: UserGroupIcon,
  customers: UserMultipleIcon,
  merchants: Store01Icon,
  partners: Car01Icon,
  orders: ShoppingBag01Icon,
  settings: Settings01Icon,
  devices: LaptopIcon,
  shield: Shield01Icon,
  verified: CheckmarkCircle02Icon,
  refresh: RefreshIcon,
  plus: PlusSignIcon,
  search: Search01Icon,
  arrowRight: ArrowRight01Icon,
  arrowLeft: ArrowLeft01Icon,
  copy: Copy01Icon,
  edit: Edit02Icon,
  view: ViewIcon,
  delete: Delete02Icon,
  filter: FilterIcon,
  ban: ShieldBanIcon,
  userBlock: UserBlock01Icon,
  userCheck: UserCheck01Icon,
  userRemove: UserRemove01Icon,
  clock: Clock01Icon,
  key: Key01Icon,
  alert: Alert02Icon,
  impersonate: UserSwitchIcon,
} as const;

export function AdminIcon({ name, className }: { name: AdminNavIconName; className?: string }) {
  const icon = ADMIN_ICON_MAP[name];
  return <HugeiconsIcon icon={icon} className={cn('h-4 w-4 shrink-0', className)} />;
}

export interface AdminSidebarNavItem {
  href: string;
  label: string;
  icon: AdminNavIconName;
  matchPrefixes?: string[];
  badge?: string | number;
}

export interface AdminSidebarNavGroup {
  title: string;
  items: AdminSidebarNavItem[];
}

export interface AdminSidebarShellProps {
  appName: string;
  brandSubtitle?: string;
  badgeText?: string;
  userName?: string | null;
  userEmail?: string | null;
  profileHref?: string;
  currentPath: string;
  groups: AdminSidebarNavGroup[];
  pageTitle?: string;
  pageDescription?: string;
  headerActions?: ReactNode;
  onSignOut?: () => void | Promise<void>;
  children: ReactNode;
}

function isNavItemActive(currentPath: string, item: AdminSidebarNavItem): boolean {
  if (item.href === '/') {
    if (currentPath === '/') {
      return true;
    }
    return Boolean(
      item.matchPrefixes?.some(
        (prefix) => currentPath === prefix || currentPath.startsWith(`${prefix}/`),
      ),
    );
  }

  if (currentPath === item.href || currentPath.startsWith(`${item.href}/`)) {
    return true;
  }

  return Boolean(
    item.matchPrefixes?.some(
      (prefix) => currentPath === prefix || currentPath.startsWith(`${prefix}/`),
    ),
  );
}

function SidebarNavContent({
  appName,
  brandSubtitle,
  badgeText,
  userName,
  userEmail,
  profileHref,
  currentPath,
  groups,
  collapsed,
  onToggleCollapse,
  onNavigate,
  onSignOut,
}: {
  appName: string;
  brandSubtitle?: string;
  badgeText?: string;
  userName?: string | null;
  userEmail?: string | null;
  profileHref?: string;
  currentPath: string;
  groups: AdminSidebarNavGroup[];
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onSignOut?: () => void | Promise<void>;
}) {
  return (
    <div className="flex h-full flex-col justify-between gap-4 p-3">
      <div className="flex flex-col gap-3.5">
        <div
          className={cn(
            'flex px-1 py-0.5',
            collapsed ? 'flex-col items-center gap-2' : 'items-center justify-between gap-2',
          )}
        >
          <Link
            href="/"
            render={renderNextLink('/')}
            onClick={onNavigate}
            aria-label={appName}
            className="flex min-w-0 items-center gap-2.5 text-foreground no-underline"
          >
            <AppAvatar
              name={appName}
              fallback="AG"
              color="accent"
              size="sm"
              className="h-9 w-9 shrink-0 rounded-xl font-bold"
            />
            {!collapsed ? (
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-semibold tracking-tight text-foreground">
                  {appName}
                </span>
                {brandSubtitle ? (
                  <span className="truncate text-[11px] text-muted">{brandSubtitle}</span>
                ) : null}
              </div>
            ) : null}
          </Link>

          {onToggleCollapse ? (
            <Button
              isIconOnly
              size="sm"
              variant="ghost"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onPress={onToggleCollapse}
              className="hidden shrink-0 lg:inline-flex"
            >
              <HugeiconsIcon icon={SidebarLeftIcon} className="h-4 w-4 text-muted" />
            </Button>
          ) : null}
        </div>

        <Separator />

        <nav aria-label="Admin navigation" className="flex flex-col gap-4">
          {groups.map((group) => (
            <div key={group.title} className="flex flex-col gap-1">
              {!collapsed ? (
                <p className="px-2.5 pb-0.5 text-[11px] font-semibold tracking-wider text-muted uppercase">
                  {group.title}
                </p>
              ) : null}
              <div className="flex flex-col gap-1">
                {group.items.map((item) => {
                  const active = isNavItemActive(currentPath, item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      render={renderNextLink(item.href)}
                      onClick={onNavigate}
                      aria-label={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group flex items-center rounded-xl py-2 text-sm no-underline transition-colors w-full',
                        collapsed ? 'justify-center px-2' : 'justify-between gap-2.5 px-2.5',
                        active
                          ? 'bg-accent/12 font-semibold text-foreground ring-1 ring-accent/25'
                          : 'font-medium text-muted hover:bg-surface-secondary hover:text-foreground',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <AdminIcon
                          name={item.icon}
                          className={cn(
                            active ? 'text-accent' : 'text-muted group-hover:text-foreground',
                          )}
                        />
                        {!collapsed ? <span className="truncate">{item.label}</span> : null}
                      </span>
                      {!collapsed && item.badge !== undefined ? (
                        <Chip size="sm" variant="soft" color={active ? 'accent' : 'default'}>
                          <Chip.Label>{item.badge}</Chip.Label>
                        </Chip>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="flex flex-col gap-3">
        <Separator />
        {!collapsed ? (
          profileHref ? (
            <Link
              href={profileHref}
              render={renderNextLink(profileHref)}
              onClick={onNavigate}
              className="flex flex-col gap-2 rounded-xl border border-border/70 bg-surface-secondary/50 p-2.5 no-underline transition-colors hover:border-accent/40 hover:bg-surface-secondary/80 w-full items-start"
            >
              <div className="flex items-center gap-2.5">
                <AppAvatar
                  name={userName || userEmail || 'Admin'}
                  size="sm"
                  color="default"
                  className="h-8 w-8 shrink-0"
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-xs font-semibold text-foreground">
                    {userName || 'Platform Staff'}
                  </span>
                  {userEmail ? (
                    <span className="truncate text-[11px] text-muted">{userEmail}</span>
                  ) : null}
                </div>
              </div>
              {badgeText ? (
                <div className="flex items-center justify-between gap-2">
                  <Chip size="sm" variant="soft" color="accent">
                    <Chip.Label className="capitalize">{badgeText.replace(/_/g, ' ')}</Chip.Label>
                  </Chip>
                  <span className="text-[10px] font-medium text-muted">View profile</span>
                </div>
              ) : null}
            </Link>
          ) : (
            <div className="flex flex-col gap-2 rounded-xl border border-border/70 bg-surface-secondary/50 p-2.5">
              <div className="flex items-center gap-2.5">
                <AppAvatar
                  name={userName || userEmail || 'Admin'}
                  size="sm"
                  color="default"
                  className="h-8 w-8 shrink-0"
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-xs font-semibold text-foreground">
                    {userName || 'Platform Staff'}
                  </span>
                  {userEmail ? (
                    <span className="truncate text-[11px] text-muted">{userEmail}</span>
                  ) : null}
                </div>
              </div>
              {badgeText ? (
                <div className="flex items-center justify-between gap-2">
                  <Chip size="sm" variant="soft" color="accent">
                    <Chip.Label className="capitalize">{badgeText.replace(/_/g, ' ')}</Chip.Label>
                  </Chip>
                  <span className="text-[10px] font-medium text-muted">Active session</span>
                </div>
              ) : null}
            </div>
          )
        ) : profileHref ? (
          <Link
            href={profileHref}
            render={renderNextLink(profileHref)}
            onClick={onNavigate}
            aria-label="My Profile"
            className="flex justify-center no-underline w-full"
          >
            <AppAvatar
              name={userName || userEmail || 'Admin'}
              size="sm"
              color="default"
              className="h-8 w-8 shrink-0"
            />
          </Link>
        ) : null}

        <div
          className={cn(
            'flex items-center gap-2',
            collapsed ? 'flex-col justify-center' : 'justify-between',
          )}
        >
          <ThemeSwitch compact={collapsed} />
          {onSignOut ? (
            <Button
              size="sm"
              variant="outline"
              isIconOnly={collapsed}
              aria-label="Sign out"
              onPress={onSignOut}
              className={collapsed ? undefined : 'flex-1'}
            >
              <HugeiconsIcon icon={Logout01Icon} className="h-4 w-4 shrink-0" />
              {!collapsed ? <span>Sign Out</span> : null}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function AdminSidebarShell({
  appName,
  brandSubtitle = 'Operations Console',
  badgeText,
  userName,
  userEmail,
  profileHref,
  currentPath,
  groups,
  pageTitle,
  pageDescription,
  headerActions,
  onSignOut,
  children,
}: AdminSidebarShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 border-r border-border bg-surface transition-[width] duration-200 lg:flex lg:flex-col',
          collapsed ? 'w-19' : 'w-64',
        )}
      >
        <SidebarNavContent
          appName={appName}
          brandSubtitle={brandSubtitle}
          badgeText={badgeText}
          userName={userName}
          userEmail={userEmail}
          profileHref={profileHref}
          currentPath={currentPath}
          groups={groups}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((prev) => !prev)}
          onSignOut={onSignOut}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="lg:hidden">
              <Drawer isOpen={mobileOpen} onOpenChange={setMobileOpen}>
                <Button
                  isIconOnly
                  size="sm"
                  variant="outline"
                  aria-label="Open navigation menu"
                  onPress={() => setMobileOpen(true)}
                >
                  <HugeiconsIcon icon={Menu01Icon} className="h-4 w-4" />
                </Button>
                <Drawer.Backdrop>
                  <Drawer.Content placement="left">
                    <Drawer.Dialog className="h-full w-72 max-w-[85vw] bg-surface p-0 outline-none">
                      <SidebarNavContent
                        appName={appName}
                        brandSubtitle={brandSubtitle}
                        badgeText={badgeText}
                        userName={userName}
                        userEmail={userEmail}
                        profileHref={profileHref}
                        currentPath={currentPath}
                        groups={groups}
                        collapsed={false}
                        onNavigate={() => setMobileOpen(false)}
                        onSignOut={onSignOut}
                      />
                    </Drawer.Dialog>
                  </Drawer.Content>
                </Drawer.Backdrop>
              </Drawer>
            </div>

            <div className="flex min-w-0 flex-col">
              {pageTitle ? (
                <h1 className="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
                  {pageTitle}
                </h1>
              ) : null}
              {pageDescription ? (
                <p className="hidden truncate text-xs text-muted sm:block">{pageDescription}</p>
              ) : null}
            </div>
          </div>

          {headerActions ? (
            <div className="flex shrink-0 items-center gap-2">{headerActions}</div>
          ) : null}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
