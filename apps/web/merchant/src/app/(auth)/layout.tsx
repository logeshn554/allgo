import type { ReactNode } from 'react';
import { AuthLayout } from '@org/ui-web';

export default function MerchantAuthLayout({ children }: { children: ReactNode }) {
  return (
    <AuthLayout
      brandName="AllGo Merchant Studio"
      brandBadge="Merchant"
      asideTitle="Sell Across Brands, Stores & Home Kitchens"
      asideDescription="Sign in with your phone number to manage your storefront, catalog, branches, and customer orders."
    >
      {children}
    </AuthLayout>
  );
}
