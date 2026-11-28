export interface AllGoAuthTheme {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  border: string;
  input: string;
  destructive: string;
  destructiveForeground: string;
  destructiveSurface: string;
  radius: number;
}

export const shadcnTokens: Record<'light' | 'dark', AllGoAuthTheme> = {
  light: {
    background: '#FFFFFF',
    foreground: '#0A0A0A',
    card: '#FFFFFF',
    cardForeground: '#0A0A0A',
    primary: '#171717',
    primaryForeground: '#FAFAFA',
    secondary: '#F5F5F5',
    secondaryForeground: '#171717',
    muted: '#F5F5F5',
    mutedForeground: '#737373',
    border: '#E5E5E5',
    input: '#E5E5E5',
    destructive: '#DC2626',
    destructiveForeground: '#FFFFFF',
    destructiveSurface: '#FEF2F2',
    radius: 10,
  },
  dark: {
    background: '#0A0A0A',
    foreground: '#FAFAFA',
    card: '#171717',
    cardForeground: '#FAFAFA',
    primary: '#E5E5E5',
    primaryForeground: '#171717',
    secondary: '#262626',
    secondaryForeground: '#FAFAFA',
    muted: '#262626',
    mutedForeground: '#A3A3A3',
    border: '#262626',
    input: '#303030',
    destructive: '#EF4444',
    destructiveForeground: '#FAFAFA',
    destructiveSurface: '#2A1215',
    radius: 10,
  },
};
