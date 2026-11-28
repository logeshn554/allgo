'use client';

import { CustomerBottomNav } from '@/components/CustomerBottomNav';
import { CustomerFooter } from '@/components/CustomerFooter';
import { CustomerHeader } from '@/components/CustomerHeader';
import { CustomerOnboardingDialog } from '@/components/CustomerOnboardingDialog';
import { CustomerSessionProvider } from '@/components/CustomerSessionContext';
import type React from 'react';

export function CustomerShell({
  initialUser = null,
  children,
}: {
  initialUser?: any | null;
  children: React.ReactNode;
}) {
  return (
    <CustomerSessionProvider initialUser={initialUser}>
      <div className="flex min-h-screen flex-col bg-muted/25 pb-16 md:pb-0">
        <CustomerHeader />
        <CustomerOnboardingDialog />
        <div className="flex-1">{children}</div>
        <CustomerFooter />
        <CustomerBottomNav />
      </div>
    </CustomerSessionProvider>
  );
}
