import { Button } from 'heroui-native/button';
import { useUniwind } from 'uniwind';
import { setMobileTheme } from '../lib/theme-persistence';

/**
 * Toggle and persist light/dark Uniwind and HeroUI Native themes.
 */
export function MobileThemeSwitch() {
  const { theme } = useUniwind();
  const isDark = theme === 'dark';

  return (
    <Button variant="tertiary" onPress={() => setMobileTheme(isDark ? 'light' : 'dark')}>
      {isDark ? 'Light Mode' : 'Dark Mode'}
    </Button>
  );
}
