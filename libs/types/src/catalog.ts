export interface CatalogCategorySummary {
  id: string;
  storeId: string | null;
  parentId: string | null;
  name: string;
  slug: string;
  categoryType: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
}

export interface CatalogItemSummary {
  id: string;
  storeId: string;
  categoryId: string | null;
  name: string;
  slug: string;
  description: string | null;
  itemType: string;
  basePrice: string;
  compareAtPrice: string | null;
  currency: string;
  sku: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
  quantityOnHand?: number | null;
}

export interface ProductVariantSummary {
  id: string;
  catalogItemId: string;
  name: string;
  sku: string | null;
  price: string;
  attributes: Record<string, string>;
  isAvailable: boolean;
  createdAt: string;
}

export interface ProductImageSummary {
  id: string;
  catalogItemId: string;
  url: string;
  altText: string | null;
  sortOrder: number;
}

export interface MenuSummary {
  id: string;
  storeId: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface OfferSummary {
  id: string;
  storeId: string;
  title: string;
  code: string | null;
  discountType: string;
  discountValue: string;
  minOrderAmount: string | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  createdAt: string;
}

export interface PromotionSummary {
  id: string;
  storeId: string;
  headline: string;
  body: string;
  bannerImageUrl: string | null;
  isActive: boolean;
  createdAt: string;
}
