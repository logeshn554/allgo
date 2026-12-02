'use client';

import type { ReactNode } from 'react';
import { I18nProvider } from '@heroui/react';
import { ThemeProvider } from 'next-themes';

export interface ClientProvidersProps {
  lang: string;
  children: ReactNode;
  defaultTheme?: string;
  nonce?: string;
}

/**
 * Shared client-side HeroUI locale and next-themes providers for web apps.
 */
export function ClientProviders({
  lang,
  children,
  defaultTheme = 'light',
  nonce,
}: ClientProvidersProps) {
  return (
    <I18nProvider locale={lang}>
      <ThemeProvider
        attribute={['class', 'data-theme']}
        defaultTheme={defaultTheme}
        enableSystem={false}
        disableTransitionOnChange
        nonce={nonce}
      >
        {children}
      </ThemeProvider>
    </I18nProvider>
  );
}
