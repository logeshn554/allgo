import type { ReactNode } from 'react';
import { AuthLayout } from '@org/ui-web';

export default function CustomerAuthLayout({ children }: { children: ReactNode }) {
  return (
    <AuthLayout
      brandName="AllGo"
      brandBadge="Customer"
      asideTitle="Food, Groceries, Home Chefs & Rides"
      asideDescription="Sign in or create your account in seconds using your phone number and one-time verification code."
    >
      {children}
    </AuthLayout>
  );
}
