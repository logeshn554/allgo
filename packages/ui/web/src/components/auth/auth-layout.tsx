'use client';

import type { ReactNode } from 'react';
import { Alert, Card, Link, Separator, Skeleton } from '@heroui/react';
import { cn } from '../../utils';
import { AppAvatar } from '../tables/app-data-display';
import { renderNextLink } from './auth-phone-input';

export interface AuthHighlightItem {
  title: string;
  description: string;
  icon?: ReactNode;
}

export interface AuthLayoutProps {
  brandName: string;
  brandBadge?: string;
  variant?: 'default' | 'admin';
  children: ReactNode;
  asideTitle?: string;
  asideSubtitle?: string;
  asideDescription?: string;
  highlights?: readonly AuthHighlightItem[];
  footerNote?: string;
}

export function AuthLayout({ brandName, children, asideTitle, asideSubtitle }: AuthLayoutProps) {
  const tagline = asideSubtitle || asideTitle;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground sm:px-6">
      <div className="flex w-full max-w-lg flex-col items-center gap-6">
        <header className="flex flex-col items-center gap-2 text-center">
          <Link
            href="/"
            render={renderNextLink('/')}
            className="flex items-center gap-2.5 text-foreground no-underline"
          >
            <AppAvatar
              name={brandName}
              fallback="AG"
              color="accent"
              size="sm"
              className="h-9 w-9 rounded-xl font-bold"
            />
            <span className="text-lg font-semibold tracking-tight">{brandName}</span>
          </Link>
          {tagline ? <p className="max-w-sm text-sm text-muted">{tagline}</p> : null}
        </header>

        <main className="flex w-full justify-center">{children}</main>
      </div>
    </div>
  );
}

export function AuthCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card
      className={cn(
        'animate-auth-enter w-full max-w-105 rounded-2xl border-none bg-none p-2 shadow-none sm:p-3',
        className,
      )}
    >
      {children}
    </Card>
  );
}

export function AuthHeader({
  title,
  subtitle,
  badge,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
}) {
  return (
    <Card.Header className="flex flex-col gap-1 pb-2">
      {badge ? <span className="text-xs font-medium text-muted">{badge}</span> : null}
      <Card.Title className="text-xl font-semibold tracking-tight">{title}</Card.Title>
      {subtitle ? (
        <Card.Description className="text-sm leading-relaxed text-muted">
          {subtitle}
        </Card.Description>
      ) : null}
    </Card.Header>
  );
}

export function AuthFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card.Footer
      className={cn(
        'flex flex-col items-center gap-3 pt-3 text-center text-xs text-muted',
        className,
      )}
    >
      <Separator />
      {children}
    </Card.Footer>
  );
}

export function AuthErrorMessage({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <Alert
      status="danger"
      className="animate-auth-enter mb-1 rounded-xl border border-danger/35 bg-danger/5"
    >
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Description className="text-sm">{message}</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}

export function AuthSuccessMessage({
  title,
  message,
}: {
  title?: string;
  message?: string | null;
}) {
  if (!message) return null;
  return (
    <Alert
      status="success"
      className="animate-auth-enter mb-1 rounded-xl border border-success/35 bg-success/5"
    >
      <Alert.Indicator />
      <Alert.Content>
        {title ? <Alert.Title className="text-xs font-semibold">{title}</Alert.Title> : null}
        <Alert.Description className="text-sm">{message}</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}

export function AuthInfoAlert({ title, message }: { title?: string; message: string }) {
  return (
    <Alert
      status="default"
      className="animate-auth-enter rounded-xl border border-border bg-surface-secondary/60"
    >
      <Alert.Indicator />
      <Alert.Content>
        {title ? <Alert.Title className="text-xs font-semibold">{title}</Alert.Title> : null}
        <Alert.Description className="text-xs text-muted">{message}</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}

export function AuthLoadingState() {
  return (
    <AuthCard>
      <Card.Header className="flex flex-col gap-2 pb-3">
        <Skeleton className="h-6 w-40 rounded-lg" />
        <Skeleton className="h-4 w-60 rounded-lg" />
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
      </Card.Content>
    </AuthCard>
  );
}
