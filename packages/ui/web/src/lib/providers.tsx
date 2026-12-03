'use client';

import type { ReactNode } from 'react';
import { I18nProvider, Toast } from '@heroui/react';
import { ThemeProvider } from 'next-themes';

export type AppBrand = 'admin' | 'customer' | 'merchant' | 'driver';

export interface ClientProvidersProps {
  lang: string;
  children: ReactNode;
  defaultTheme?: string;
  nonce?: string;
  brand?: AppBrand;
}

/**
 * Shared client-side HeroUI locale, toast, and next-themes providers for web apps.
 */
export function ClientProviders({
  lang,
  children,
  defaultTheme = 'light',
  nonce,
  brand,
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
        <div data-brand={brand} className="min-h-screen bg-background text-foreground">
          {children}
        </div>
        <Toast.Provider placement="bottom end" />
      </ThemeProvider>
    </I18nProvider>
  );
}
