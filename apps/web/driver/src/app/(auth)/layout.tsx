import type { ReactNode } from 'react';
import { AuthLayout } from '@org/ui-web';

export default function DriverAuthLayout({ children }: { children: ReactNode }) {
  return (
    <AuthLayout
      brandName="AllGo Mobility Partner"
      brandBadge="Partner"
      asideTitle="Deliver Orders or Drive Passengers"
      asideDescription="Sign in with your phone number to manage delivery jobs, passenger rides, vehicle registration, and earnings."
    >
      {children}
    </AuthLayout>
  );
}
