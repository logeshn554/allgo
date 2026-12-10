export type BundleOrderType = 'food' | 'grocery' | 'product' | 'home_food';

export interface BundleStoreGroup {
  storeId: string;
  orderType: BundleOrderType;
  itemCount: number;
}

export function inferBundleOrderType(
  businessType?: string | null,
  itemType?: string | null,
): BundleOrderType {
  if (itemType === 'grocery' || businessType === 'independent_store') return 'grocery';
  if (itemType === 'home_food' || businessType === 'home_kitchen') return 'home_food';
  if (itemType === 'product' || businessType === 'brand') return 'product';
  return 'food';
}

export function groupCartLinesByStore(
  lines: Array<{
    storeId: string;
    quantity: number;
    itemType?: string | null;
    businessType?: string | null;
  }>,
): BundleStoreGroup[] {
  const storeMap = new Map<string, BundleStoreGroup>();
  for (const line of lines) {
    const existing = storeMap.get(line.storeId);
    const orderType = existing?.orderType ?? inferBundleOrderType(line.businessType, line.itemType);
    storeMap.set(line.storeId, {
      storeId: line.storeId,
      orderType,
      itemCount: (existing?.itemCount ?? 0) + line.quantity,
    });
  }
  return Array.from(storeMap.values());
}
