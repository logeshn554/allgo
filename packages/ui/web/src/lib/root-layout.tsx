import '../styles.css';
import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { isRTL } from '@heroui/react';
import { ClientProviders } from './providers';

export interface WebRootLayoutProps {
  children: ReactNode;
  defaultTheme?: string;
}

/**
 * Shared Next.js App Router root HTML shell with HeroUI locale, theme, and CSP nonce support.
 */
export async function WebRootLayout({ children, defaultTheme = 'light' }: WebRootLayoutProps) {
  const headerList = await headers();
  const acceptLanguage = headerList.get('accept-language');
  const lang = acceptLanguage?.split(/[,;]/)[0] || 'en-US';
  const nonce = headerList.get('x-nonce') ?? undefined;

  return (
    <html lang={lang} dir={isRTL(lang) ? 'rtl' : 'ltr'} suppressHydrationWarning>
      <head>
        {nonce ? <meta property="csp-nonce" content={nonce} /> : null}
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body className="bg-background text-foreground">
        <ClientProviders lang={lang} defaultTheme={defaultTheme} nonce={nonce}>
          {children}
        </ClientProviders>
      </body>
    </html>
  );
}
