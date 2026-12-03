import type { ReactNode } from 'react';
import { WebRootLayout } from '@org/ui-web/next';

export const metadata = {
  title: 'AllGo Merchant Studio',
  description: 'Manage brands, stores, restaurants, home kitchens, catalog, and orders.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <WebRootLayout brand="merchant">{children}</WebRootLayout>;
}
