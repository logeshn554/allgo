'use client';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  HugeiconsIcon,
} from '@allgo/ui';
import { Alert02Icon, Home01Icon, RefreshIcon } from '@allgo/ui/icons';
import Link from 'next/link';
import { useEffect } from 'react';

export default function CustomerError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const message =
    error instanceof Error
      ? error.message
      : 'Something unexpected happened while loading this page.';

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/25 p-6">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-6" />
          </div>
          <CardTitle>Something went wrong</CardTitle>
          <CardDescription>{message}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap justify-center gap-2.5">
          <Button size="sm" onClick={() => retry()} className="gap-1.5">
            <HugeiconsIcon icon={RefreshIcon} strokeWidth={2} className="size-4" />
            <span>Try Again</span>
          </Button>
          <Button
            nativeButton={false}
            size="sm"
            variant="outline"
            className="gap-1.5"
            render={<Link href="/" />}
          >
            <HugeiconsIcon icon={Home01Icon} strokeWidth={2} className="size-4" />
            <span>Go to Storefront</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
