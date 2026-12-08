'use client';

import type { ComponentProps } from 'react';
import { Button, Spinner } from '@heroui/react';

export interface AppButtonProps extends ComponentProps<typeof Button> {
  isLoading?: boolean;
  isPending?: boolean;
  loadingText?: string;
}

export function AppButton({
  children,
  isLoading = false,
  isPending = false,
  loadingText,
  isDisabled,
  ...props
}: AppButtonProps) {
  const loading = Boolean(isLoading || isPending);

  return (
    <Button {...props} isDisabled={Boolean(isDisabled || loading)}>
      {loading ? (
        <span className="inline-flex items-center gap-2">
          <Spinner size="sm" color="current" />
          <span>{loadingText ?? (typeof children === 'function' ? 'Loading...' : children)}</span>
        </span>
      ) : (
        children
      )}
    </Button>
  );
}
