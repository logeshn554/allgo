'use client';

import type { ReactNode } from 'react';
import { Card } from '@heroui/react';
import { cn } from '../../utils';

export interface AppCardProps {
  title?: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
}

export function AppCard({
  title,
  description,
  footer,
  children,
  className,
  headerClassName,
  contentClassName,
}: AppCardProps) {
  return (
    <Card className={cn('w-full border border-border bg-surface shadow-none', className)}>
      {title || description ? (
        <Card.Header className={headerClassName}>
          {title ? <Card.Title>{title}</Card.Title> : null}
          {description ? <Card.Description>{description}</Card.Description> : null}
        </Card.Header>
      ) : null}
      <Card.Content className={contentClassName}>{children}</Card.Content>
      {footer ? <Card.Footer>{footer}</Card.Footer> : null}
    </Card>
  );
}
