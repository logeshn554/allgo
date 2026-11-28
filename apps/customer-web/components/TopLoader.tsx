'use client';

import NextTopLoader from 'nextjs-toploader';

export function TopLoader() {
  return (
    <NextTopLoader
      color="var(--primary)"
      initialPosition={0.12}
      crawlSpeed={180}
      height={3}
      crawl
      showSpinner={false}
      easing="ease"
      speed={220}
      shadow={false}
      zIndex={60}
    />
  );
}
