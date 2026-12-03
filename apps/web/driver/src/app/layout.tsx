import type { ReactNode } from 'react';
import { WebRootLayout } from '@org/ui-web/next';

export const metadata = {
  title: 'AllGo Mobility Partner',
  description: 'Delivery & passenger ride partner portal for AllGo Platform.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <WebRootLayout brand="driver">{children}</WebRootLayout>;
}
