import { inferVerticalFromMerchantType } from '@/lib/api';

export function getItemPrice(item: any): number {
  return Number(
    item.effectivePriceInr ??
      item.effective_price_inr ??
      item.salePriceInr ??
      item.sale_price_inr ??
      item.basePriceInr ??
      item.base_price_inr ??
      0,
  );
}

export function getOutletId(o: any): string {
  return String(o?.outletId || o?.outlet_id || o?.id || '');
}

export function getOutletName(o: any): string {
  return o?.outletName || o?.outlet_name || o?.name || 'AllGo Store';
}

export function isOutletOpen(o: any): boolean {
  return o?.isOpen !== false && o?.is_open !== false;
}

export function normalizeOutlet(o: any) {
  const merchantType = o?.merchantType || o?.merchant_type;
  return {
    ...o,
    id: getOutletId(o),
    outletId: getOutletId(o),
    outletName: getOutletName(o),
    merchantType,
    verticalType:
      o?.verticalType || o?.vertical_type || inferVerticalFromMerchantType(merchantType),
    addressLine1: o?.addressLine1 || o?.address_line1 || o?.address || '',
    zoneName: o?.zoneName || o?.zone_name || '',
    isOpen: isOutletOpen(o),
  };
}

export function getItemImage(item: any): string | null {
  return (
    item?.imageUrl ||
    item?.image_url ||
    (Array.isArray(item?.images)
      ? item.images.find((u: any) => typeof u === 'string' && u.trim())
      : null) ||
    null
  );
}

/**
 * Prioritize items with distinct image URLs before repeating any visual in a showcase grid.
 */
export function pickUniqueImageItems<T>(items: T[], count: number): T[] {
  const seenImages = new Set<string>();
  const primary: T[] = [];
  const overflow: T[] = [];

  for (const item of items) {
    const img = getItemImage(item);
    if (img && !seenImages.has(img)) {
      seenImages.add(img);
      primary.push(item);
    } else {
      overflow.push(item);
    }
  }

  return [...primary, ...overflow].slice(0, count);
}
