'use client';

export function VegIndicator({ isVeg }: { isVeg?: boolean | null }) {
  const veg = isVeg !== false;
  return (
    <span
      title={veg ? 'Vegetarian' : 'Non-Vegetarian'}
      aria-label={veg ? 'Vegetarian' : 'Non-Vegetarian'}
      className={`inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border ${
        veg ? 'border-emerald-600' : 'border-red-600'
      }`}
    >
      <span className={`size-2 rounded-full ${veg ? 'bg-emerald-600' : 'bg-red-600'}`} />
    </span>
  );
}

export function formatVerticalLabel(vertical?: string | null): string {
  const v = String(vertical || 'FOOD').toUpperCase();
  if (v === 'GROCERY' || v === 'GROCERY_STORE' || v === 'DARK_STORE') return 'Quick Mart';
  if (v === 'HOME_MADE' || v === 'HOME_SELLER') return 'Home Kitchen';
  if (v === 'CLOUD_KITCHEN') return 'Cloud Kitchen';
  return 'Restaurant';
}
