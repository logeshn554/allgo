export const webTheme = {
  light: {
    accent: 'oklch(0.0822 0.0329 9.432)',
    accentForeground: 'oklch(0.9962 0.0183 106.728)',
    background: 'oklch(0.9962 0.0183 106.728)',
    foreground: 'oklch(0.0822 0.0329 9.432)',
    surface: 'oklch(100% 0 0)',
    surfaceForeground: 'oklch(0.0822 0.0329 9.432)',
    muted: 'oklch(0.48 0.012 9.432)',
    border: 'oklch(0.9 0.012 106.728)',
  },
  dark: {
    accent: 'oklch(0.9962 0.0183 106.728)',
    accentForeground: 'oklch(0.0822 0.0329 9.432)',
    background: 'oklch(0.0822 0.0329 9.432)',
    foreground: 'oklch(0.9962 0.0183 106.728)',
    surface: 'oklch(0.145 0.024 9.432)',
    surfaceForeground: 'oklch(0.9962 0.0183 106.728)',
    muted: 'oklch(0.72 0.012 106.728)',
    border: 'oklch(0.27 0.018 9.432)',
  },
} as const;

export type WebColorScheme = keyof typeof webTheme;
export type WebThemeTokens = (typeof webTheme)[WebColorScheme];
