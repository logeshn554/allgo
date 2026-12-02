'use client';

import { Button } from '@heroui/react';
import { useTheme } from 'next-themes';
import { useMounted } from '../hooks/use-mounted';

/**
 * Toggle between light and dark HeroUI themes.
 */
export function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();

  const isDark = mounted && resolvedTheme === 'dark';

  return (
    <Button variant="tertiary" onPress={() => setTheme(isDark ? 'light' : 'dark')}>
      {mounted ? (isDark ? 'Light Mode' : 'Dark Mode') : 'Toggle Theme'}
    </Button>
  );
}
