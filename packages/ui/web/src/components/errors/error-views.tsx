'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Chip, Link, Separator, Surface } from '@heroui/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Alert02Icon,
  Home01Icon,
  Refresh01Icon,
  Search01Icon,
  ShieldBanIcon,
} from '@hugeicons/core-free-icons';
import { renderNextLink } from '../auth/auth-phone-input';
import { AppAvatar } from '../tables/app-data-display';

interface StatusErrorShellProps {
  codeLabel: string;
  chipColor: 'danger' | 'default' | 'warning';
  icon: ReactNode;
  iconBgClass: string;
  title: string;
  description: string;
  reference?: string;
  actions: ReactNode;
  homeHref?: string;
}

function StatusErrorShell({
  codeLabel,
  chipColor,
  icon,
  iconBgClass,
  title,
  description,
  reference,
  actions,
  homeHref = '/',
}: StatusErrorShellProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground sm:px-6">
      <div className="flex w-full max-w-105 flex-col items-center gap-6">
        <Link
          href={homeHref}
          render={renderNextLink(homeHref)}
          className="flex items-center gap-2.5 text-foreground no-underline"
        >
          <AppAvatar
            name="AllGo"
            fallback="AG"
            color="accent"
            size="sm"
            className="h-9 w-9 rounded-xl font-bold"
          />
          <span className="text-lg font-semibold tracking-tight">AllGo</span>
        </Link>

        <Card className="animate-auth-enter w-full rounded-2xl border border-border bg-surface p-2 sm:p-3">
          <Card.Header className="flex flex-col gap-3 pb-2">
            <div className="flex items-center justify-between gap-2">
              <Surface
                variant="secondary"
                className={`flex h-10 w-10 items-center justify-center rounded-xl border border-border ${iconBgClass}`}
              >
                {icon}
              </Surface>
              <Chip size="sm" variant="soft" color={chipColor}>
                <Chip.Label className="font-medium tracking-wide">{codeLabel}</Chip.Label>
              </Chip>
            </div>
            <div className="flex flex-col gap-1">
              <Card.Title className="text-xl font-semibold tracking-tight">{title}</Card.Title>
              <Card.Description className="text-sm leading-relaxed text-muted">
                {description}
              </Card.Description>
            </div>
          </Card.Header>

          {reference ? (
            <Card.Content className="pt-1">
              <div className="rounded-xl border border-border bg-surface-secondary/70 px-3.5 py-2 font-mono text-xs text-muted">
                Reference: {reference}
              </div>
            </Card.Content>
          ) : null}

          <Card.Footer className="flex flex-col gap-3 pt-3">
            <Separator />
            <div className="flex w-full flex-col gap-2 sm:flex-row">{actions}</div>
          </Card.Footer>
        </Card>
      </div>
    </div>
  );
}

export interface RouteErrorViewProps {
  title?: string;
  description?: string;
  error?: Error & { digest?: string };
  onReset?: () => void;
  homeHref?: string;
}

export function RouteErrorView({
  title = 'Something went wrong',
  description = 'An unexpected error occurred while loading this page. Please try again.',
  error,
  onReset,
  homeHref = '/',
}: RouteErrorViewProps) {
  const router = useRouter();

  return (
    <StatusErrorShell
      codeLabel="500 · Application Error"
      chipColor="danger"
      iconBgClass="text-danger"
      icon={<HugeiconsIcon icon={Alert02Icon} size={20} strokeWidth={1.75} aria-hidden="true" />}
      title={title}
      description={description}
      reference={error?.digest}
      homeHref={homeHref}
      actions={
        <>
          {onReset ? (
            <Button variant="primary" onPress={onReset} className="w-full sm:flex-1">
              <HugeiconsIcon icon={Refresh01Icon} size={16} strokeWidth={1.75} aria-hidden="true" />
              Try Again
            </Button>
          ) : null}
          <Button
            variant={onReset ? 'outline' : 'primary'}
            onPress={() => router.push(homeHref)}
            className="w-full sm:flex-1"
          >
            <HugeiconsIcon icon={Home01Icon} size={16} strokeWidth={1.75} aria-hidden="true" />
            Back to Home
          </Button>
        </>
      }
    />
  );
}

export function NotFoundView({
  title = 'Page not found',
  description = 'The page you are looking for does not exist or has been moved.',
  homeHref = '/',
}: {
  title?: string;
  description?: string;
  homeHref?: string;
}) {
  const router = useRouter();

  return (
    <StatusErrorShell
      codeLabel="404 · Not Found"
      chipColor="default"
      iconBgClass="text-foreground"
      icon={<HugeiconsIcon icon={Search01Icon} size={20} strokeWidth={1.75} aria-hidden="true" />}
      title={title}
      description={description}
      homeHref={homeHref}
      actions={
        <Button variant="primary" onPress={() => router.push(homeHref)} className="w-full">
          <HugeiconsIcon icon={Home01Icon} size={16} strokeWidth={1.75} aria-hidden="true" />
          Go to Home
        </Button>
      }
    />
  );
}

export function ForbiddenView({
  title = 'Access denied',
  description = 'You do not have permission to access this application or resource.',
  loginHref = '/login',
  homeHref = '/',
}: {
  title?: string;
  description?: string;
  loginHref?: string;
  homeHref?: string;
}) {
  const router = useRouter();

  return (
    <StatusErrorShell
      codeLabel="403 · Forbidden"
      chipColor="warning"
      iconBgClass="text-warning"
      icon={<HugeiconsIcon icon={ShieldBanIcon} size={20} strokeWidth={1.75} aria-hidden="true" />}
      title={title}
      description={description}
      homeHref={homeHref}
      actions={
        <>
          <Button
            variant="primary"
            onPress={() => router.push(loginHref)}
            className="w-full sm:flex-1"
          >
            Switch Account
          </Button>
          <Button
            variant="outline"
            onPress={() => router.push(homeHref)}
            className="w-full sm:flex-1"
          >
            <HugeiconsIcon icon={Home01Icon} size={16} strokeWidth={1.75} aria-hidden="true" />
            Back to Home
          </Button>
        </>
      }
    />
  );
}
