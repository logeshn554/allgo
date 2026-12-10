import { useEffect, useRef } from 'react';

/**
 * Shared live polling hook for cross-role synchronization across Customer, Driver, and Merchant.
 * Runs the provided callback on a steady interval while enabled and cleans up on unmount.
 */
export function useLivePolling(
  callback: () => void | Promise<void>,
  intervalMs = 10_000,
  enabled = true,
) {
  const savedCallback = useRef(callback);
  savedCallback.current = callback;

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;
    const timer = setInterval(() => {
      void savedCallback.current();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, enabled]);
}
