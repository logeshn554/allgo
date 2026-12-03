'use client';

import { Button } from '@heroui/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Moon02Icon, Sun01Icon } from '@hugeicons/core-free-icons';
import { useTheme } from 'next-themes';
import { useMounted } from '../hooks/use-mounted';
import { cn } from '../utils';

export interface ThemeSwitchProps {
  compact?: boolean;
  className?: string;
}

/**
 * Toggle between light and dark HeroUI themes.
 */
export function ThemeSwitch({ compact = false, className }: ThemeSwitchProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();

  const isDark = mounted && resolvedTheme === 'dark';
  const label = mounted ? (isDark ? 'Light Mode' : 'Dark Mode') : 'Theme';

  return (
    <Button
      size="sm"
      variant="outline"
      isIconOnly={compact}
      aria-label={label}
      onPress={() => setTheme(isDark ? 'light' : 'dark')}
      className={cn(className)}
    >
      <HugeiconsIcon icon={isDark ? Sun01Icon : Moon02Icon} className="h-4 w-4 shrink-0" />
      {!compact ? <span>{label}</span> : null}
    </Button>
  );
}
