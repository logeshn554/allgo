'use client';

import type { ReactNode } from 'react';
import { Avatar, Chip, Pagination, Table, Tabs } from '@heroui/react';

export interface AppAvatarProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  color?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  fallback?: string;
  className?: string;
}

export function AppAvatar({
  src,
  name,
  size = 'md',
  color = 'default',
  fallback,
  className,
}: AppAvatarProps) {
  const initials =
    fallback ??
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');

  return (
    <Avatar size={size} color={color} className={className}>
      {src ? <Avatar.Image src={src} alt={name} /> : null}
      <Avatar.Fallback>{initials || 'AG'}</Avatar.Fallback>
    </Avatar>
  );
}

export interface AppBadgeProps {
  children: ReactNode;
  color?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  variant?: 'primary' | 'secondary' | 'soft';
}

export function AppBadge({ children, color = 'default', variant = 'soft' }: AppBadgeProps) {
  return (
    <Chip color={color} variant={variant} size="sm">
      <Chip.Label>{children}</Chip.Label>
    </Chip>
  );
}

export { Table as AppTable, Pagination as AppPagination, Tabs as AppTabs };
