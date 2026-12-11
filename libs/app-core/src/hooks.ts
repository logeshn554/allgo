'use client';

import { useCallback, useMemo, useState } from 'react';
import type { CartLineItemData } from './props';
import { calculateCartSummary } from './view-models';

/**
 * @deprecated For customer commerce, use the canonical server-backed cart in `apps/mobile/customer/src/store/session.tsx` instead of local-only `useCartState`.
 */
export function useCartState(initialItems: CartLineItemData[] = []) {
  const [items, setItems] = useState<CartLineItemData[]>(initialItems);

  const addItem = useCallback((item: CartLineItemData) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.catalogItemId === item.catalogItemId);
      if (existing) {
        return prev.map((i) =>
          i.catalogItemId === item.catalogItemId
            ? { ...i, quantity: i.quantity + item.quantity }
            : i,
        );
      }
      return [...prev, item];
    });
  }, []);

  const updateQuantity = useCallback((catalogItemId: string, quantity: number) => {
    setItems((prev) =>
      quantity <= 0
        ? prev.filter((i) => i.catalogItemId !== catalogItemId)
        : prev.map((i) => (i.catalogItemId === catalogItemId ? { ...i, quantity } : i)),
    );
  }, []);

  const removeItem = useCallback((catalogItemId: string) => {
    setItems((prev) => prev.filter((i) => i.catalogItemId !== catalogItemId));
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const summary = useMemo(() => calculateCartSummary(items), [items]);

  return { items, summary, addItem, updateQuantity, removeItem, clear };
}

export function useStepper(totalSteps: number, initialStep = 0) {
  const [currentStep, setCurrentStep] = useState(initialStep);

  const next = useCallback(() => {
    setCurrentStep((s) => Math.min(Math.max(0, totalSteps - 1), s + 1));
  }, [totalSteps]);

  const prev = useCallback(() => {
    setCurrentStep((s) => Math.max(0, s - 1));
  }, []);

  const goTo = useCallback(
    (step: number) => {
      setCurrentStep(Math.min(Math.max(0, totalSteps - 1), Math.max(0, step)));
    },
    [totalSteps],
  );

  return { currentStep, next, prev, goTo };
}
