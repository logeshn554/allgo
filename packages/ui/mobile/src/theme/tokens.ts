export const mobileTheme = {
  light: {
    accent: '#070001',
    accentForeground: '#fffff1',
    background: '#fffff1',
    foreground: '#070001',
    surface: '#ffffff',
    surfaceForeground: '#070001',
    muted: '#6e6466',
    border: '#e5e3d8',
  },
  dark: {
    accent: '#fffff1',
    accentForeground: '#070001',
    background: '#070001',
    foreground: '#fffff1',
    surface: '#140c0e',
    surfaceForeground: '#fffff1',
    muted: '#b5b2a6',
    border: '#2e2224',
  },
} as const;

export type MobileColorScheme = keyof typeof mobileTheme;
export type MobileThemeTokens = (typeof mobileTheme)[MobileColorScheme];
