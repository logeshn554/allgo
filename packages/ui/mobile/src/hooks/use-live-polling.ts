import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/**
 * Shared live polling hook for cross-role synchronization across Customer, Driver, and Merchant.
 * Automatically pauses when the app is backgrounded and prevents overlapping in-flight requests.
 */
export function useLivePolling(
  callback: () => void | Promise<void>,
  intervalMs = 10_000,
  enabled = true,
) {
  const savedCallback = useRef(callback);
  const inFlightRef = useRef(false);
  const appStateRef = useRef<AppStateStatus | string | null | undefined>(AppState.currentState);
  savedCallback.current = callback;

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    const runTick = () => {
      if (inFlightRef.current || appStateRef.current !== 'active') return;
      inFlightRef.current = true;
      Promise.resolve(savedCallback.current()).finally(() => {
        inFlightRef.current = false;
      });
    };

    const sub = AppState.addEventListener('change', (nextState) => {
      const wasInactive = appStateRef.current !== 'active';
      appStateRef.current = nextState;
      if (wasInactive && nextState === 'active') {
        runTick();
      }
    });

    const timer = setInterval(runTick, intervalMs);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [intervalMs, enabled]);
}
