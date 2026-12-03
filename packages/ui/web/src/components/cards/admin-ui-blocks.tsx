'use client';

import { Suspense, type ReactNode } from 'react';
import { Card, Chip, Link, Skeleton } from '@heroui/react';
import { cn } from '../../utils';
import { AdminIcon, type AdminNavIconName } from '../admin-sidebar-shell';
import { renderNextLink } from '../auth/auth-phone-input';

export interface AdminStatCardProps {
  label: string;
  value: number | string | null;
  hint?: string;
  icon: AdminNavIconName;
  href?: string;
}

export function AdminStatCard({ label, value, hint, icon, href }: AdminStatCardProps) {
  const card = (
    <Card
      className={cn(
        'h-full w-full rounded-2xl border border-border bg-surface p-4 shadow-none transition-colors',
        href && 'hover:border-accent/40 hover:bg-surface-secondary/30',
      )}
    >
      <Card.Header className="flex flex-row items-center justify-between gap-2 p-0 pb-2">
        <Card.Title className="text-xs font-medium text-muted">{label}</Card.Title>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-foreground">
          <AdminIcon name={icon} />
        </span>
      </Card.Header>
      <Card.Content className="p-0">
        {value !== null ? (
          <p className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
            {typeof value === 'number' ? value.toLocaleString('en-IN') : value}
          </p>
        ) : (
          <Skeleton className="h-9 w-20 rounded-lg" />
        )}
        {hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
      </Card.Content>
    </Card>
  );

  if (!href) {
    return card;
  }

  return (
    <Link href={href} render={renderNextLink(href)} className="block h-full no-underline w-full">
      {card}
    </Link>
  );
}

export interface AdminWorkspaceTileProps {
  href: string;
  title: string;
  description: string;
  icon: AdminNavIconName;
  badge?: string;
}

export function AdminWorkspaceTile({
  href,
  title,
  description,
  icon,
  badge,
}: AdminWorkspaceTileProps) {
  return (
    <Link href={href} render={renderNextLink(href)} className="group block h-full no-underline w-full">
      <Card className="flex  h-full flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-none transition-colors hover:border-accent/40 hover:bg-surface-secondary/40">
        <Card.Header className="flex flex-row items-start justify-between gap-3 p-0 pb-2">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent">
              <AdminIcon name={icon} />
            </span>
            <Card.Title className="text-sm font-semibold text-foreground">{title}</Card.Title>
          </div>
          {badge ? (
            <Chip size="sm" variant="soft" color="default">
              <Chip.Label>{badge}</Chip.Label>
            </Chip>
          ) : (
            <AdminIcon
              name="arrowRight"
              className="mt-1 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
            />
          )}
        </Card.Header>
        <Card.Content className="p-0">
          <p className="text-xs leading-relaxed text-muted">{description}</p>
        </Card.Content>
      </Card>
    </Link>
  );
}

export function AdminPageSkeleton({
  statsCount = 0,
  rowsCount = 5,
  showHeaderCard = false,
}: {
  statsCount?: number;
  rowsCount?: number;
  showHeaderCard?: boolean;
}) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      {statsCount > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: statsCount }, (_, idx) => (
            <Skeleton key={idx} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
      ) : null}

      {showHeaderCard ? <Skeleton className="h-32 w-full rounded-2xl" /> : null}

      <Card className="rounded-2xl border border-border bg-surface p-4 shadow-none sm:p-5">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-6 w-40 rounded-lg" />
            <Skeleton className="h-9 w-56 rounded-xl" />
          </div>
          {Array.from({ length: rowsCount }, (_, idx) => (
            <Skeleton key={idx} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      </Card>
    </div>
  );
}

export function AdminLazySection({
  fallback,
  children,
}: {
  fallback?: ReactNode;
  children: ReactNode;
}) {
  return <Suspense fallback={fallback ?? <AdminPageSkeleton rowsCount={4} />}>{children}</Suspense>;
}
