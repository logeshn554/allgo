'use client';

import type { ReactNode } from 'react';
import { Alert, EmptyState, Skeleton, Spinner, toast } from '@heroui/react';
import { AppButton } from '../buttons/app-button';
import { cn } from '../../utils';

export function AppSpinner({
  size = 'md',
  label,
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn('inline-flex items-center gap-2', className)} role="status">
      <Spinner size={size} />
      {label ? <span className="text-sm text-muted">{label}</span> : null}
    </div>
  );
}

export function AppSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn('rounded-xl', className)} />;
}

export function AppEmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  className,
}: {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <EmptyState
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-secondary/40 p-8 text-center',
        className,
      )}
    >
      {icon ? <div className="mb-3 text-muted">{icon}</div> : null}
      <p className="text-base font-semibold text-foreground">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-muted">{description}</p> : null}
      {actionLabel && onAction ? (
        <AppButton className="mt-4" size="sm" variant="secondary" onPress={onAction}>
          {actionLabel}
        </AppButton>
      ) : null}
    </EmptyState>
  );
}

export function AppErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  className,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <Alert status="danger" className={cn('w-full', className)}>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        <Alert.Description>{message}</Alert.Description>
        {onRetry ? (
          <div className="mt-2">
            <AppButton size="sm" variant="outline" onPress={onRetry}>
              Try again
            </AppButton>
          </div>
        ) : null}
      </Alert.Content>
    </Alert>
  );
}

export const appToast = {
  success: (title: string, description?: string) => toast.success(title, { description }),
  danger: (title: string, description?: string) => toast.danger(title, { description }),
  warning: (title: string, description?: string) => toast.warning(title, { description }),
  info: (title: string, description?: string) => toast.info(title, { description }),
};
