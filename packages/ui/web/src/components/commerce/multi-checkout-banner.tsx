'use client';

import { Button, Chip } from '@heroui/react';

export interface MultiCheckoutBannerProps {
  storeCount: number;
  maxStores?: number;
  ctaLabel?: string;
  onAddStore?: () => void;
  compact?: boolean;
}

/**
 * Shared Web banner & upsell for AllGo Grocery + Food Multi-Checkout (1 shared delivery fee).
 */
export function MultiCheckoutBanner({
  storeCount,
  maxStores = 3,
  ctaLabel = '+ Add Grocery / Food (1 Fee Multi-Checkout)',
  onAddStore,
  compact = false,
}: MultiCheckoutBannerProps) {
  const isUnlocked = storeCount >= 2 && storeCount <= maxStores;

  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent/5 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <Chip size="sm" color={isUnlocked ? 'success' : 'accent'} variant="soft">
            {isUnlocked
              ? `Multi-Checkout Active (${storeCount}/${maxStores} stores)`
              : `${storeCount}/${maxStores} stores`}
          </Chip>
          <span className="text-xs font-medium text-foreground">
            {isUnlocked
              ? '1 shared delivery fee unlocked — one partner picks up all stops.'
              : 'Combine 2–3 food & grocery stores into one delivery fee.'}
          </span>
        </div>
        {!isUnlocked && onAddStore ? (
          <Button size="sm" variant="secondary" onPress={onAddStore}>
            {ctaLabel}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium text-foreground">
      <span className="rounded-full bg-surface-secondary px-3 py-1">
        {storeCount}/{maxStores} Stores in Bundle
      </span>
      <span className="rounded-full bg-surface-secondary px-3 py-1">
        {isUnlocked ? 'Single Delivery Fee Unlocked' : 'Add 2+ stores to unlock'}
      </span>
    </div>
  );
}
