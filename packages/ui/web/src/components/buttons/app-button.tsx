'use client';

import type { ComponentProps } from 'react';
import { Button, Spinner } from '@heroui/react';

export interface AppButtonProps extends ComponentProps<typeof Button> {
  isLoading?: boolean;
  loadingText?: string;
}

export function AppButton({
  children,
  isLoading = false,
  loadingText,
  isDisabled,
  ...props
}: AppButtonProps) {
  return (
    <Button {...props} isDisabled={Boolean(isDisabled || isLoading)}>
      {isLoading ? (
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
