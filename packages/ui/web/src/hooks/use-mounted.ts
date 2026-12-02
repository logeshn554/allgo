'use client';

import { useEffect, useState } from 'react';

/**
 * Return true after client hydration to prevent SSR/CSR mismatches.
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return mounted;
}
