import { HugeiconsIcon } from '@allgo/ui';
import { ArrowLeft01Icon } from '@allgo/ui/icons';
import Link from 'next/link';
import type React from 'react';

export const metadata = {
  title: 'AllGo Customer - Sign In',
  description: 'Sign in or create your AllGo customer account for orders, quick mart & city rides.',
};

export default function CustomerAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-linear-to-b from-muted/50 via-background to-muted/30 px-3 py-8 sm:px-4 sm:py-12">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between px-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 -mx-4 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
            <span>Back to AllGo Storefront</span>
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}
