'use client';

import { HugeiconsIcon } from '@allgo/ui';
import { WifiOff01Icon } from '@allgo/ui/icons';
import { useSyncExternalStore } from 'react';

function subscribe(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getSnapshot(): boolean {
  return navigator.onLine;
}

function getServerSnapshot(): boolean {
  return true;
}

export function OfflineBanner() {
  const isOnline = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-destructive px-4 py-2 text-xs font-medium text-destructive-foreground shadow-md"
    >
      <HugeiconsIcon icon={WifiOff01Icon} strokeWidth={2} className="size-4 shrink-0" />
      <span>You are offline. Check your internet connection to continue.</span>
    </div>
  );
}
