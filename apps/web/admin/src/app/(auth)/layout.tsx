import type { ReactNode } from 'react';
import { QAdminAuthLayout } from '@org/ui-web';

export default function AdminAuthLayout({ children }: { children: ReactNode }) {
  return <QAdminAuthLayout>{children}</QAdminAuthLayout>;
}
