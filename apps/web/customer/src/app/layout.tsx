import type { ReactNode } from 'react';
import { WebRootLayout } from '@org/ui-web/next';

export const metadata = {
  title: 'AllGo | Shop, Food, Home Chefs & Rides',
  description:
    'Discover nearby stores, brands, home chefs, order food & groceries, and book rides.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <WebRootLayout brand="customer">{children}</WebRootLayout>;
}
