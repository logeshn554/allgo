export const mobileTheme = {
  light: {
    accent: '#5B33F6',
    accentSecondary: '#FF7A2F',
    accentForeground: '#FFFFFF',
    background: '#F6F4FF',
    foreground: '#1E0E62',
    surface: '#FFFFFF',
    surfaceForeground: '#1E0E62',
    muted: '#6B6385',
    border: '#E8E3FA',
    success: '#10B981',
    warning: '#F97316',
    danger: '#EF4444',
  },
  dark: {
    accent: '#7C5CFF',
    accentSecondary: '#FF8A47',
    accentForeground: '#FFFFFF',
    background: '#0F0B1E',
    foreground: '#F8F7FF',
    surface: '#19142E',
    surfaceForeground: '#F8F7FF',
    muted: '#A69EC2',
    border: '#2E264D',
    success: '#34D399',
    warning: '#FB923C',
    danger: '#F87171',
  },
} as const;

export type MobileColorScheme = keyof typeof mobileTheme;
export type MobileThemeTokens = (typeof mobileTheme)[MobileColorScheme];
