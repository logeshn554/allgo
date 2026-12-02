'use client';

import { Button, Chip } from '@heroui/react';
import { ThemeSwitch } from '@org/ui-web';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const NAV_ITEMS = [
  { href: '/', label: 'Operations Overview' },
  { href: '/auth-settings', label: 'Auth Policies' },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-default bg-surface p-5 md:flex">
        <div className="flex items-center gap-3 pb-6">
          <div className="flex size-9 items-center justify-center rounded-xl bg-accent text-sm font-bold text-accent-foreground">
            A
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">AllGo Admin</p>
            <Chip color="default">Super Console</Chip>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1.5" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link key={item.href} href={item.href}>
                <Button variant={active ? 'primary' : 'ghost'} fullWidth className="justify-start">
                  {item.label}
                </Button>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-default pt-4">
          <Link href="/login">
            <Button variant="outline" size="sm" fullWidth>
              Switch Account
            </Button>
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-default bg-surface px-6 py-3">
          <div className="flex items-center gap-2 md:hidden">
            {NAV_ITEMS.map((item) => (
              <Link key={item.href} href={item.href}>
                <Button variant={pathname === item.href ? 'primary' : 'ghost'} size="sm">
                  {item.label}
                </Button>
              </Link>
            ))}
          </div>
          <div className="hidden text-xs font-medium text-muted md:block">
            AllGo Operations & Policy Control Plane
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login" className="md:hidden">
              <Button variant="outline" size="sm">
                Sign In
              </Button>
            </Link>
            <ThemeSwitch />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          <div className="mx-auto max-w-6xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
