'use client';

import { Card, CardContent, CardHeader } from '../components/card';
import { Separator } from '../components/separator';
import { Skeleton } from '../components/skeleton';

export interface AuthPortalSkeletonProps {
  showSwitchMode?: boolean;
}

/** Skeleton for the inner form area of AllGoAuthPortal while auth policy is loading. */
export function AuthPortalFormSkeleton({ showSwitchMode = true }: AuthPortalSkeletonProps) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading sign-in options">
      <div className="space-y-2">
        <Skeleton className="h-4 w-36 rounded-md" />
        <Skeleton className="h-9 w-full rounded-4xl" />
      </div>
      <Skeleton className="h-9 w-full rounded-4xl" />

      <div className="relative my-2 flex items-center gap-3">
        <Separator className="flex-1" />
        <Skeleton className="h-3 w-5 rounded-md" />
        <Separator className="flex-1" />
      </div>

      <Skeleton className="h-9 w-full rounded-4xl" />

      {showSwitchMode && (
        <div className="pt-2 flex justify-center">
          <Skeleton className="h-3.5 w-44 rounded-md" />
        </div>
      )}
    </div>
  );
}

/** Full-card skeleton matching AllGoAuthPortal for Suspense fallbacks on auth pages. */
export function AllGoAuthPortalSkeleton({ showSwitchMode = true }: AuthPortalSkeletonProps) {
  return (
    <Card
      className="mx-auto w-full max-w-md shadow-sm"
      aria-busy="true"
      aria-label="Loading authentication"
    >
      <CardHeader className="text-center space-y-1.5">
        <Skeleton className="mx-auto mb-2 size-12 rounded-xl" />
        <Skeleton className="mx-auto h-6 w-44 rounded-md" />
        <Skeleton className="mx-auto h-4 w-56 rounded-md" />
      </CardHeader>
      <CardContent>
        <AuthPortalFormSkeleton showSwitchMode={showSwitchMode} />
      </CardContent>
    </Card>
  );
}
