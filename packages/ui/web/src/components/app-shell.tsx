'use client';

import type { ReactNode } from 'react';
import { Button, Chip } from '@heroui/react';
import { AppAvatar } from './tables/app-data-display';
import { ThemeSwitch } from './theme-switch';

export interface AppShellProps {
  appName: string;
  badgeText?: string;
  userLabel?: string | null;
  navItems: Array<{ id: string; label: string }>;
  activeNav: string;
  onSelectNav: (id: string) => void;
  onSignOut?: () => void;
  children: ReactNode;
}

export function AppShell({
  appName,
  badgeText,
  userLabel,
  navItems,
  activeNav,
  onSelectNav,
  onSignOut,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <AppAvatar
              name={appName}
              fallback="AG"
              color="accent"
              size="sm"
              className="h-8 w-8 rounded-lg font-bold"
            />
            <span className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
              {appName}
            </span>
            {badgeText ? (
              <Chip size="sm" variant="soft" color="accent">
                <Chip.Label>{badgeText}</Chip.Label>
              </Chip>
            ) : null}
          </div>
          <div className="flex items-center gap-2.5">
            {userLabel ? (
              <span className="hidden text-xs text-muted sm:inline">{userLabel}</span>
            ) : null}
            <ThemeSwitch />
            {onSignOut ? (
              <Button size="sm" variant="outline" onPress={onSignOut}>
                Sign Out
              </Button>
            ) : null}
          </div>
        </div>
        <nav
          aria-label="Primary"
          className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 pb-2.5 sm:px-6"
        >
          {navItems.map((item) => {
            const active = item.id === activeNav;
            return (
              <Button
                key={item.id}
                size="sm"
                variant={active ? 'primary' : 'ghost'}
                onPress={() => onSelectNav(item.id)}
                className="shrink-0 whitespace-nowrap"
              >
                {item.label}
              </Button>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
