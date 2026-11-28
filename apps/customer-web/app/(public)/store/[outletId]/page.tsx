'use client';

import { CartSheet } from '@/components/CartSheet';
import { DbMediaImage } from '@/components/DbMediaImage';
import { type NotificationLevel, SubscribeButton } from '@/components/SubscribeButton';
import { VegIndicator, formatVerticalLabel } from '@/components/VegBadge';
import { customerApi } from '@/lib/api';
import {
  isUnauthenticatedError,
  redirectToLoginForProduct,
  redirectToLoginWithFavorite,
  useAutoApplyFavorite,
} from '@/lib/favorite-intent';
import { decodeStoreRef, isRawUuid, storeHref } from '@/lib/store-ref';
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertTitle,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  HugeiconsIcon,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Skeleton,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
  Toggle,
  toast,
} from '@allgo/ui';
import {
  Add01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  Clock01Icon,
  FavouriteIcon,
  Location01Icon,
  Remove01Icon,
  Search01Icon,
  ShoppingCart01Icon,
  Store01Icon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

const SORT_LABELS: Record<string, string> = {
  default: 'Recommended',
  price_asc: 'Price: Low → High',
  price_desc: 'Price: High → Low',
};

function getItemPrice(item: any): number {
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

function getItemImage(item: any): string | null {
  return (
    item?.imageUrl ||
    item?.image_url ||
    (Array.isArray(item?.images)
      ? item.images.find((u: any) => typeof u === 'string' && u.trim())
      : null) ||
    null
  );
}

function StoreCatalogContent() {
  const params = useParams<{ outletId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawOutletId = params.outletId;
  const outletId = decodeStoreRef(rawOutletId);
  const rawItemParam = searchParams.get('item');
  const initialItemId = rawItemParam ? decodeStoreRef(rawItemParam) : null;
  const autoOpenedItemRef = useRef<string | null>(null);

  useEffect(() => {
    if (isRawUuid(rawOutletId) || (rawItemParam && isRawUuid(rawItemParam))) {
      router.replace(storeHref(outletId, initialItemId));
    }
  }, [rawOutletId, rawItemParam, outletId, initialItemId, router]);

  const [user, setUser] = useState<any>(null);
  const [outlet, setOutlet] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subTargetType, setSubTargetType] = useState<'MERCHANT' | 'OUTLET'>('OUTLET');
  const [subTargetId, setSubTargetId] = useState<string>(outletId);
  const [subNotificationLevel, setSubNotificationLevel] = useState<NotificationLevel>('ALL');

  useAutoApplyFavorite((favOutletId) => {
    if (favOutletId === outletId) setIsFavorite(true);
  }, Boolean(user?.id));

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc'>('default');
  const [visibleLimit, setVisibleLimit] = useState(9);
  const [loadingMore, setLoadingMore] = useState(false);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [statusNotice, setStatusNotice] = useState<{ text: string; isError?: boolean } | null>(
    null,
  );

  // Customization modal state
  const [customItem, setCustomItem] = useState<any>(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedOptions, setSelectedOptions] = useState<Record<string, any[]>>({});
  const [specialNote, setSpecialNote] = useState('');
  const [modalQty, setModalQty] = useState(1);

  const [replacePrompt, setReplacePrompt] = useState<{
    itemId: string;
    itemName: string;
    variantId?: string;
    selectedOptions?: any[];
    specialInstructions?: string;
    qty: number;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!outletId) return;
    setLoading(true);
    try {
      const [me, details, catRes, prodRes, cartRes, favRes, subsRes] = await Promise.all([
        customerApi.getMe().catch(() => null),
        customerApi.getOutletDetails(outletId).catch(() => null),
        customerApi.getOutletCategories(outletId).catch(() => []),
        customerApi.getOutletProducts(outletId).catch(() => ({ items: [] })),
        customerApi.getCart().catch(() => null),
        customerApi.getFavorites().catch(() => []),
        customerApi.listSubscriptions().catch(() => []),
      ]);
      setUser(me);
      setOutlet(details);
      setCategories(Array.isArray(catRes) ? catRes : []);
      setProducts(
        Array.isArray(prodRes?.items) ? prodRes.items : Array.isArray(prodRes) ? prodRes : [],
      );
      setCart(cartRes);
      if (Array.isArray(favRes)) {
        setIsFavorite(favRes.some((f: any) => (f.id || f.outletId || f.outlet_id) === outletId));
      }
      if (Array.isArray(subsRes)) {
        const outletSub = subsRes.find((s: any) => s.targetId === outletId);
        const merchantSub =
          !outletSub && details?.merchantId
            ? subsRes.find((s: any) => s.targetId === details.merchantId)
            : null;
        const subMatch = outletSub || merchantSub;
        if (subMatch) {
          setIsSubscribed(true);
          setSubTargetType(subMatch.targetType === 'MERCHANT' ? 'MERCHANT' : 'OUTLET');
          setSubTargetId(subMatch.targetId);
          setSubNotificationLevel(subMatch.notificationLevel || 'ALL');
        }
      }
      customerApi.recordStoreView(outletId).catch(() => {});
    } finally {
      setLoading(false);
    }
  }, [outletId]);

  useEffect(() => {
    void loadData();
    const onCart = () => {
      customerApi
        .getCart()
        .then((c) => setCart(c))
        .catch(() => {});
    };
    window.addEventListener('allgo:cart-updated', onCart);
    return () => window.removeEventListener('allgo:cart-updated', onCart);
  }, [loadData]);

  const resetPagination = () => setVisibleLimit(9);

  useEffect(() => {
    const el = bottomSentinelRef.current;
    if (!el || loading || visibleLimit >= products.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setLoadingMore(true);
          setTimeout(() => {
            setVisibleLimit((n) => n + 9);
            setLoadingMore(false);
          }, 260);
        }
      },
      { rootMargin: '160px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, visibleLimit, products.length]);

  const cartItemByItemId = useMemo(() => {
    const map = new Map<string, any>();
    if (Array.isArray(cart?.items)) {
      for (const ci of cart.items) {
        if (ci.outletId === outletId) {
          map.set(ci.itemId, ci);
        }
      }
    }
    return map;
  }, [cart, outletId]);

  const openQuickView = useCallback(
    async (item: any) => {
      setCustomItem(item);
      setCustomError(null);
      setSelectedVariantId('');
      setSelectedOptions({});
      setSpecialNote('');
      setModalQty(1);
      setCustomLoading(true);
      try {
        const detailed = await customerApi.getProductDetails(item.id, outletId);
        setCustomItem(detailed);
        if (Array.isArray(detailed?.variants) && detailed.variants.length > 0) {
          const firstAvail =
            detailed.variants.find((v: any) => v.isAvailable !== false) || detailed.variants[0];
          setSelectedVariantId(firstAvail?.id || '');
        }
        if (Array.isArray(detailed?.optionGroups) && detailed.optionGroups.length > 0) {
          const defaults: Record<string, any[]> = {};
          for (const g of detailed.optionGroups) {
            const minReq = Number(g.minSelections || (g.isRequired ? 1 : 0));
            if (minReq > 0 && Array.isArray(g.options) && g.options.length > 0) {
              const availOpts = g.options.filter((o: any) => o.isAvailable !== false);
              if (availOpts.length > 0) {
                defaults[g.id] = availOpts.slice(0, minReq).map((opt: any) => ({
                  groupId: g.id,
                  groupName: g.name,
                  optionId: opt.id,
                  optionName: opt.name,
                  priceInr: Number(opt.priceInr || 0),
                }));
              }
            }
          }
          setSelectedOptions(defaults);
        }
      } catch {
        // Keep base item info if details endpoint fails
      } finally {
        setCustomLoading(false);
      }
    },
    [outletId],
  );

  const performAddToCart = async (
    itemId: string,
    itemName: string,
    qty = 1,
    opts?: {
      variantId?: string;
      selectedOptions?: any[];
      specialInstructions?: string;
      replaceCart?: boolean;
      sourceItem?: any;
    },
  ) => {
    setStatusNotice(null);

    if (
      opts?.sourceItem &&
      !opts.variantId &&
      !opts.selectedOptions &&
      ((Array.isArray(opts.sourceItem.variants) && opts.sourceItem.variants.length > 0) ||
        (Array.isArray(opts.sourceItem.optionGroups) && opts.sourceItem.optionGroups.length > 0) ||
        opts.sourceItem.hasVariants ||
        opts.sourceItem.hasOptions ||
        opts.sourceItem.isCustomizable)
    ) {
      await openQuickView(opts.sourceItem);
      return;
    }

    const currentOutletId = cart?.outlet?.id || cart?.items?.[0]?.outletId;
    if (
      !opts?.replaceCart &&
      currentOutletId &&
      currentOutletId !== outletId &&
      cart?.items?.length > 0
    ) {
      setReplacePrompt({
        itemId,
        itemName,
        qty,
        variantId: opts?.variantId,
        selectedOptions: opts?.selectedOptions,
        specialInstructions: opts?.specialInstructions,
      });
      return;
    }

    try {
      if (!user?.id) {
        redirectToLoginForProduct(router, outletId, itemId, itemName);
        return;
      }
      const updated = await customerApi.addToCart(outletId, itemId, qty, {
        variantId: opts?.variantId,
        selectedOptions: opts?.selectedOptions,
        specialInstructions: opts?.specialInstructions,
        replaceCartIfDifferentOutlet: opts?.replaceCart,
      });
      setCart(updated);
      setStatusNotice({ text: `Added "${itemName}" to your cart.` });
      toast.add({
        title: 'Added to cart',
        description: `"${itemName}" was added to your cart.`,
        type: 'success',
        timeout: 3000,
      });
    } catch (err: any) {
      if (isUnauthenticatedError(err)) {
        redirectToLoginForProduct(router, outletId, itemId, itemName);
        return;
      }
      const msg = err?.message || 'Please sign in to add items to your cart.';
      if (opts?.sourceItem && /variant|option|custom|required/i.test(msg)) {
        await openQuickView(opts.sourceItem);
        setCustomError('Please choose your required variant or add-ons below.');
        return;
      }
      setStatusNotice({ text: msg, isError: true });
      toast.add({ title: 'Could not add item', description: msg, type: 'error', timeout: 4000 });
    }
  };

  const handleUpdateQty = async (cartItemId: string, nextQty: number) => {
    setStatusNotice(null);
    try {
      const updated =
        nextQty <= 0
          ? await customerApi.removeCartItem(cartItemId)
          : await customerApi.updateCartItem(cartItemId, nextQty);
      setCart(updated);
    } catch (err: any) {
      const msg = err?.message || 'Unable to update cart.';
      setStatusNotice({ text: msg, isError: true });
      toast.add({ title: 'Cart error', description: msg, type: 'error', timeout: 4000 });
    }
  };

  useEffect(() => {
    if (
      !loading &&
      initialItemId &&
      products.length > 0 &&
      autoOpenedItemRef.current !== initialItemId
    ) {
      const match = products.find((p) => p.id === initialItemId);
      if (match) {
        autoOpenedItemRef.current = initialItemId;
        void openQuickView(match);
      }
    }
  }, [loading, initialItemId, products, openQuickView]);

  const toggleOptionSelection = (group: any, opt: any) => {
    setSelectedOptions((prev) => {
      const current = prev[group.id] || [];
      const exists = current.some((o) => o.optionId === opt.id);
      const maxSel = Number(group.maxSelections || 1);
      if (exists) {
        return { ...prev, [group.id]: current.filter((o) => o.optionId !== opt.id) };
      }
      const entry = {
        groupId: group.id,
        groupName: group.name,
        optionId: opt.id,
        optionName: opt.name,
        priceInr: Number(opt.priceInr || 0),
      };
      if (maxSel === 1) {
        return { ...prev, [group.id]: [entry] };
      }
      if (current.length >= maxSel) {
        return { ...prev, [group.id]: [...current.slice(1), entry] };
      }
      return { ...prev, [group.id]: [...current, entry] };
    });
  };

  const selectSingleOption = (group: any, optionId: string) => {
    const opt = (group.options || []).find((o: any) => o.id === optionId);
    if (!opt) return;
    setSelectedOptions((prev) => ({
      ...prev,
      [group.id]: [
        {
          groupId: group.id,
          groupName: group.name,
          optionId: opt.id,
          optionName: opt.name,
          priceInr: Number(opt.priceInr || 0),
        },
      ],
    }));
  };

  const derivedCategories = useMemo(() => {
    if (categories.length > 0) {
      return categories.map((c: any) => ({ id: c.id, name: c.name }));
    }
    const map = new Map<string, string>();
    for (const p of products) {
      const cName = p.categoryName || p.category_name;
      const cId = p.categoryId || p.category_id || cName;
      if (cName && cId) map.set(cId, cName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [categories, products]);

  const filtered = useMemo(() => {
    const list = products.filter((p) => {
      if (vegOnly && p.isVeg === false) return false;
      if (selectedCategory !== 'ALL') {
        const pCatId = p.categoryId || p.category_id || p.categoryName || p.category_name;
        if (pCatId !== selectedCategory && p.categoryName !== selectedCategory) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          String(p.name || '')
            .toLowerCase()
            .includes(q) ||
          String(p.description || '')
            .toLowerCase()
            .includes(q) ||
          String(p.categoryName || '')
            .toLowerCase()
            .includes(q)
        );
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => getItemPrice(a) - getItemPrice(b));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => getItemPrice(b) - getItemPrice(a));
    }
    return list;
  }, [products, vegOnly, selectedCategory, search, sortBy]);

  const bannerMediaUrl = useMemo(() => {
    const direct = outlet?.bannerUrl || outlet?.logoUrl || null;
    if (direct) return direct;
    const itemWithImg = products.find((p) => getItemImage(p));
    return itemWithImg ? getItemImage(itemWithImg) : null;
  }, [outlet, products]);

  const cartItemCount = Array.isArray(cart?.items)
    ? cart.items.reduce((sum: number, i: any) => sum + Number(i.quantity || 1), 0)
    : 0;
  const cartTotal = Number(
    cart?.pricing?.finalPayableAmountInr ?? cart?.pricing?.itemsSubtotalInr ?? 0,
  );

  const modalComputedUnitPrice = useMemo(() => {
    if (!customItem) return 0;
    let total = getItemPrice(customItem);
    const variant = Array.isArray(customItem.variants)
      ? customItem.variants.find((v: any) => v.id === selectedVariantId)
      : null;
    if (variant) total += Number(variant.additionalPriceInr || 0);
    for (const opts of Object.values(selectedOptions)) {
      for (const o of opts) total += Number(o.priceInr || 0);
    }
    return total;
  }, [customItem, selectedVariantId, selectedOptions]);

  return (
    <div className="bg-muted/25">
      <main className="mx-auto max-w-7xl space-y-5 sm:space-y-6 px-3 py-4 sm:px-6 sm:py-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/" />}>AllGo Storefront</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            {outlet?.verticalType && (
              <>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link href={`/?vertical=${outlet.verticalType}`} />}>
                    {formatVerticalLabel(outlet.verticalType || outlet.merchantType)}
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
              </>
            )}
            <BreadcrumbItem>
              <BreadcrumbPage className="truncate max-w-[160px] sm:max-w-none">
                {outlet?.outletName || outlet?.name || 'Store Menu'}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        {!loading && !outlet ? (
          <Empty className="border bg-background py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={Store01Icon} />
              </EmptyMedia>
              <EmptyTitle>Store not found or currently unavailable</EmptyTitle>
              <EmptyDescription>
                This store may be offline or no longer active. Explore other stores near you.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button nativeButton={false} render={<Link href="/" />}>
                Browse All Stores
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            {/* Store Hero Card */}
            <Card className="py-0 gap-0 overflow-hidden">
              <div className="grid md:grid-cols-3">
                <div className="relative h-48 md:h-auto border-b md:border-b-0 md:border-r bg-muted/30">
                  <DbMediaImage
                    src={bannerMediaUrl}
                    alt={outlet?.outletName || outlet?.name || 'Store'}
                    category={formatVerticalLabel(outlet?.merchantType)}
                  />
                </div>
                <div className="md:col-span-2 flex flex-col justify-between p-5 sm:p-6">
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary">
                            {formatVerticalLabel(outlet?.merchantType)}
                          </Badge>
                          <Badge variant={outlet?.isOpen === false ? 'secondary' : 'default'}>
                            {outlet?.isOpen === false ? 'Currently Closed' : 'Open Now'}
                          </Badge>
                          {outlet?.zoneName && <Badge variant="outline">{outlet.zoneName}</Badge>}
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                          {outlet?.outletName || outlet?.name || 'Store Menu'}
                        </h1>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {(outlet?.merchantHandle || outlet?.handle) && (
                            <Link
                              href={`/@${outlet.merchantHandle || outlet.handle}`}
                              className="font-semibold text-primary hover:underline"
                            >
                              @{outlet.merchantHandle || outlet.handle}
                            </Link>
                          )}
                          {outlet?.businessName && outlet.businessName !== outlet.outletName && (
                            <span className="text-muted-foreground">
                              by {outlet.brandName || outlet.businessName}
                              {outlet.isVerified ? ' ✓' : ''}
                            </span>
                          )}
                        </div>
                        {(outlet?.brandTagline || outlet?.description) && (
                          <p className="text-xs text-muted-foreground line-clamp-2 max-w-xl">
                            {outlet.brandTagline || outlet.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <SubscribeButton
                          targetType={subTargetType}
                          targetId={subTargetId}
                          channelName={
                            subTargetType === 'MERCHANT'
                              ? outlet?.brandName || outlet?.businessName || outlet?.outletName
                              : outlet?.outletName || outlet?.name
                          }
                          initialSubscribed={isSubscribed}
                          initialNotificationLevel={subNotificationLevel}
                          initialSubscriberCount={
                            subTargetType === 'MERCHANT'
                              ? outlet?.merchantSubscriberCount || outlet?.subscriberCount || 0
                              : outlet?.subscriberCount || 0
                          }
                          size="sm"
                        />
                        <Button
                          variant={isFavorite ? 'default' : 'outline'}
                          size="sm"
                          className="gap-1.5"
                          onClick={async () => {
                            try {
                              const res = await customerApi.toggleFavorite(outletId);
                              setIsFavorite(res.isFavorite);
                              toast.add({
                                title: res.isFavorite
                                  ? 'Store saved to favorites'
                                  : 'Removed from favorites',
                                type: 'success',
                                timeout: 2500,
                              });
                            } catch {
                              redirectToLoginWithFavorite(router, outletId);
                            }
                          }}
                        >
                          <HugeiconsIcon icon={FavouriteIcon} className="size-4" />
                          <span>{isFavorite ? 'Saved' : 'Save'}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          onClick={() => setCartSheetOpen(true)}
                        >
                          <HugeiconsIcon icon={ShoppingCart01Icon} className="size-4" />
                          <span>Cart ({cartItemCount})</span>
                        </Button>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <HugeiconsIcon icon={Location01Icon} className="size-4 text-primary" />
                        {outlet?.addressLine1 || 'Local Neighborhood Partner'}{' '}
                        {outlet?.postalCode ? `— ${outlet.postalCode}` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <HugeiconsIcon icon={Clock01Icon} className="size-4 text-primary" />
                        Prep time ~{outlet?.defaultPrepTimeMinutes || 20} mins
                      </span>
                      {outlet?.packagingFeeInr !== undefined && (
                        <span>Packaging ₹{Number(outlet.packagingFeeInr).toFixed(0)}</span>
                      )}
                    </div>
                  </div>

                  {outlet?.openReason && outlet?.isOpen === false && (
                    <Alert className="mt-4 border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200">
                      <AlertDescription className="text-xs">{outlet.openReason}</AlertDescription>
                    </Alert>
                  )}
                </div>
              </div>
            </Card>

            {/* Category Tabs + Filter Toolbar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-3 sm:p-3.5">
              {derivedCategories.length > 0 && (
                <Tabs
                  value={selectedCategory}
                  onValueChange={(val) => {
                    setSelectedCategory(val || 'ALL');
                    resetPagination();
                  }}
                >
                  <TabsList className="h-auto w-full justify-start overflow-x-auto no-scrollbar rounded-xl p-1">
                    <TabsTrigger value="ALL" className="shrink-0 text-xs px-3 py-1.5">
                      All Items ({products.length})
                    </TabsTrigger>
                    {derivedCategories.map((cat) => (
                      <TabsTrigger
                        key={cat.id}
                        value={cat.id}
                        className="shrink-0 text-xs px-3 py-1.5"
                      >
                        {cat.name}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
                <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
                  <HugeiconsIcon
                    icon={Search01Icon}
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    className="pl-9 pr-8 rounded-xl"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      resetPagination();
                    }}
                    placeholder="Search menu or products..."
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Clear menu search"
                      onClick={() => {
                        setSearch('');
                        resetPagination();
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Toggle
                    variant="outline"
                    size="sm"
                    pressed={vegOnly}
                    onPressedChange={(v) => {
                      setVegOnly(v);
                      resetPagination();
                    }}
                    className="gap-1.5 text-xs"
                  >
                    <VegIndicator isVeg />
                    <span>Pure Veg Only</span>
                  </Toggle>
                  <Select
                    value={sortBy}
                    items={SORT_LABELS}
                    onValueChange={(val) => {
                      setSortBy((val as 'default' | 'price_asc' | 'price_desc') || 'default');
                      resetPagination();
                    }}
                  >
                    <SelectTrigger className="h-8 flex-1 sm:flex-initial sm:w-[170px] text-xs">
                      <SelectValue placeholder="Sort menu" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(SORT_LABELS).map(([k, label]) => (
                        <SelectItem key={k} value={k}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {statusNotice && (
              <Alert variant={statusNotice.isError ? 'destructive' : 'default'}>
                <AlertTitle>{statusNotice.isError ? 'Notice' : 'Cart updated'}</AlertTitle>
                <AlertDescription className="flex flex-wrap items-center gap-2">
                  <span>{statusNotice.text}</span>
                  {statusNotice.isError ? (
                    <Button
                      nativeButton={false}
                      size="xs"
                      variant="outline"
                      render={<Link href="/login" />}
                    >
                      Sign In
                    </Button>
                  ) : (
                    <Button size="xs" onClick={() => setCartSheetOpen(true)}>
                      Quick Cart ({cartItemCount})
                    </Button>
                  )}
                </AlertDescription>
                <AlertAction>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Dismiss notice"
                    onClick={() => setStatusNotice(null)}
                  >
                    <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
                  </Button>
                </AlertAction>
              </Alert>
            )}

            {/* Catalog Grid */}
            {loading ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Card key={n} className="pt-0 gap-0 overflow-hidden">
                    <Skeleton className="h-40 w-full rounded-none" />
                    <CardHeader className="p-4 space-y-2">
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3 w-full" />
                    </CardHeader>
                  </Card>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <Empty className="border bg-background">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <HugeiconsIcon icon={Search01Icon} />
                  </EmptyMedia>
                  <EmptyTitle>No matching items found</EmptyTitle>
                  <EmptyDescription>
                    Try clearing your search or switching category tabs above.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch('');
                      setVegOnly(false);
                      setSelectedCategory('ALL');
                    }}
                  >
                    Reset Filters
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.slice(0, visibleLimit).map((item) => {
                  const price = getItemPrice(item);
                  const basePrice = Number(item.basePriceInr ?? price);
                  const hasDiscount = basePrice > price && price > 0;
                  const inStock = item.isInStock !== false && item.outletIsAvailable !== false;
                  const imgSrc = getItemImage(item);
                  const cartMatch = cartItemByItemId.get(item.id);

                  return (
                    <Card
                      key={item.id}
                      className="group py-0 gap-0 flex flex-row sm:flex-col justify-between overflow-hidden transition-shadow hover:shadow-md"
                    >
                      <button
                        type="button"
                        onClick={() => void openQuickView(item)}
                        className="relative w-28 min-h-28 shrink-0 sm:w-full sm:h-44 overflow-hidden border-r sm:border-r-0 sm:border-b bg-muted/30 text-left"
                      >
                        <DbMediaImage
                          src={imgSrc}
                          alt={item.name || 'Item'}
                          category={item.categoryName || item.category_name}
                          className="transition-transform duration-300 group-hover:scale-105"
                        />
                        {!inStock && (
                          <div className="absolute inset-0 flex items-center justify-center bg-background/70">
                            <Badge variant="secondary" className="text-[10px]">
                              Out of Stock
                            </Badge>
                          </div>
                        )}
                        {hasDiscount && inStock && (
                          <Badge className="absolute left-2 top-2 sm:left-3 sm:top-3 text-[10px]">
                            Save {Math.round(((basePrice - price) / basePrice) * 100)}%
                          </Badge>
                        )}
                      </button>

                      <div className="flex flex-1 min-w-0 flex-col justify-between p-3 sm:p-4 sm:gap-2">
                        <CardHeader className="p-0 pb-1.5 sm:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <VegIndicator isVeg={item.isVeg} />
                              {item.categoryName && (
                                <span className="text-[11px] text-muted-foreground truncate">
                                  {item.categoryName}
                                </span>
                              )}
                            </div>
                            {item.preparationTimeMinutes && (
                              <span className="shrink-0 text-[11px] text-muted-foreground">
                                ~{item.preparationTimeMinutes}m
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => void openQuickView(item)}
                            className="text-left"
                          >
                            <CardTitle className="mt-1 line-clamp-1 text-sm sm:text-base group-hover:text-primary transition-colors">
                              {item.name}
                            </CardTitle>
                          </button>
                          {item.description && (
                            <CardDescription className="line-clamp-2 text-xs">
                              {item.description}
                            </CardDescription>
                          )}
                        </CardHeader>

                        <CardContent className="flex flex-wrap items-center justify-between gap-2 p-0 pt-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-bold text-sm sm:text-base">
                              ₹{price.toFixed(0)}
                            </span>
                            {hasDiscount && (
                              <span className="text-[11px] text-muted-foreground line-through">
                                ₹{basePrice.toFixed(0)}
                              </span>
                            )}
                          </div>

                          {cartMatch ? (
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void openQuickView(item)}
                                className="h-7 sm:h-8 text-[11px] sm:text-xs px-1.5 sm:px-2"
                              >
                                Options
                              </Button>
                              <div className="flex items-center gap-1 rounded-lg border border-primary bg-primary/5 p-0.5">
                                <Button
                                  size="icon-xs"
                                  variant="ghost"
                                  aria-label="Decrease quantity"
                                  onClick={() =>
                                    void handleUpdateQty(cartMatch.id, cartMatch.quantity - 1)
                                  }
                                >
                                  <HugeiconsIcon icon={Remove01Icon} className="size-3.5" />
                                </Button>
                                <span className="w-5 text-center text-xs font-bold">
                                  {cartMatch.quantity}
                                </span>
                                <Button
                                  size="icon-xs"
                                  variant="ghost"
                                  aria-label="Increase quantity"
                                  onClick={() =>
                                    void handleUpdateQty(cartMatch.id, cartMatch.quantity + 1)
                                  }
                                >
                                  <HugeiconsIcon icon={Add01Icon} className="size-3.5" />
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void openQuickView(item)}
                                className="h-7 sm:h-8 px-1.5 sm:px-2 text-[11px] sm:text-xs"
                              >
                                Customize
                              </Button>
                              <Button
                                size="sm"
                                className="h-7 sm:h-8 px-2.5 sm:px-3"
                                disabled={!inStock}
                                onClick={() =>
                                  void performAddToCart(item.id, item.name, 1, { sourceItem: item })
                                }
                              >
                                + Add
                              </Button>
                            </div>
                          )}
                        </CardContent>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Bottom Lazy Loader Sentinel & Spinner */}
            {!loading && visibleLimit < filtered.length && (
              <div
                ref={bottomSentinelRef}
                className="flex flex-col items-center justify-center gap-2 py-6"
              >
                {loadingMore ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Spinner className="size-4 text-primary" />
                    <span>Loading more menu items...</span>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    onClick={() => setVisibleLimit((n) => n + 9)}
                  >
                    <Spinner className="size-3.5 text-muted-foreground" />
                    <span>Load More Items</span>
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Sticky Floating Cart Bar */}
      {cartItemCount > 0 && (
        <div className="sticky bottom-20 md:bottom-4 z-20 mx-auto w-full max-w-[calc(100%-1rem)] sm:max-w-md px-1 sm:px-4">
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 rounded-2xl bg-primary px-3.5 sm:px-5 py-3 text-primary-foreground shadow-lg">
            <button
              type="button"
              onClick={() => setCartSheetOpen(true)}
              className="min-w-0 flex-1 text-left"
            >
              <div className="text-xs text-primary-foreground/80">
                {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} in cart
              </div>
              <div className="truncate text-sm font-bold">
                ₹{cartTotal.toFixed(0)} • Quick View Cart
              </div>
            </button>
            <Link
              href="/checkout"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary-foreground/15 px-3 py-1.5 text-xs font-semibold hover:bg-primary-foreground/25 transition-colors"
            >
              <span>Checkout</span>
              <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Product Quick-View & Customization Modal */}
      <Dialog open={Boolean(customItem)} onOpenChange={(open) => !open && setCustomItem(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          {customItem && (
            <>
              <div className="h-44 w-full overflow-hidden rounded-xl border bg-muted/30">
                <DbMediaImage
                  src={getItemImage(customItem)}
                  alt={customItem.name || 'Item'}
                  category={customItem.categoryName}
                />
              </div>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <VegIndicator isVeg={customItem.isVeg} />
                  {customItem.categoryName && (
                    <Badge variant="outline" className="text-[10px]">
                      {customItem.categoryName}
                    </Badge>
                  )}
                </div>
                <DialogTitle className="text-xl">{customItem.name}</DialogTitle>
                <DialogDescription>
                  {customItem.description || 'Prepared fresh and packed hygienically for delivery.'}
                </DialogDescription>
              </DialogHeader>

              {customLoading ? (
                <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
                  <Spinner />
                  <span>Loading customization options...</span>
                </div>
              ) : (
                <ScrollArea className="max-h-[45vh] pr-2">
                  <div className="space-y-4">
                    {/* Variants with RadioGroup */}
                    {Array.isArray(customItem.variants) && customItem.variants.length > 0 && (
                      <div className="space-y-2">
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Choose Size / Variant
                        </Label>
                        <RadioGroup
                          value={selectedVariantId}
                          onValueChange={(val) =>
                            typeof val === 'string' && setSelectedVariantId(val)
                          }
                          className="gap-2"
                        >
                          {customItem.variants.map((v: any) => (
                            <label
                              key={v.id}
                              className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                                selectedVariantId === v.id
                                  ? 'border-primary bg-primary/5 font-semibold'
                                  : 'border-border hover:bg-muted/40'
                              } ${v.isAvailable === false ? 'opacity-50 cursor-not-allowed' : ''}`}
                            >
                              <div className="flex items-center gap-2.5">
                                <RadioGroupItem value={v.id} disabled={v.isAvailable === false} />
                                <span>{v.variantName}</span>
                              </div>
                              <span>
                                {Number(v.additionalPriceInr || 0) > 0
                                  ? `+₹${Number(v.additionalPriceInr).toFixed(0)}`
                                  : 'Included'}
                              </span>
                            </label>
                          ))}
                        </RadioGroup>
                      </div>
                    )}

                    {/* Option Groups: RadioGroup for single-select, Checkbox for multi-select */}
                    {Array.isArray(customItem.optionGroups) &&
                      customItem.optionGroups.map((group: any) => {
                        const isSingle = Number(group.maxSelections || 1) === 1;
                        const selectedForGroup = selectedOptions[group.id] || [];
                        return (
                          <div key={group.id} className="space-y-2">
                            <div className="flex items-center justify-between">
                              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                {group.name}
                              </Label>
                              <span className="text-[11px] text-muted-foreground">
                                {group.isRequired ? 'Required' : 'Optional'} • Max{' '}
                                {group.maxSelections || 1}
                              </span>
                            </div>

                            {isSingle ? (
                              <RadioGroup
                                value={selectedForGroup[0]?.optionId || ''}
                                onValueChange={(val) => selectSingleOption(group, val)}
                                className="gap-1.5"
                              >
                                {(group.options || []).map((opt: any) => {
                                  const checked = selectedForGroup[0]?.optionId === opt.id;
                                  return (
                                    <label
                                      key={opt.id}
                                      className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-sm transition-colors ${
                                        checked
                                          ? 'border-primary bg-primary/5 font-medium'
                                          : 'border-border hover:bg-muted/40'
                                      } ${opt.isAvailable === false ? 'opacity-50 cursor-not-allowed' : ''}`}
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <RadioGroupItem
                                          value={opt.id}
                                          disabled={opt.isAvailable === false}
                                        />
                                        <span>{opt.name}</span>
                                      </div>
                                      <span className="text-xs text-muted-foreground">
                                        +₹{Number(opt.priceInr || 0).toFixed(0)}
                                      </span>
                                    </label>
                                  );
                                })}
                              </RadioGroup>
                            ) : (
                              <div className="grid gap-1.5">
                                {(group.options || []).map((opt: any) => {
                                  const checked = selectedForGroup.some(
                                    (o) => o.optionId === opt.id,
                                  );
                                  return (
                                    <label
                                      key={opt.id}
                                      className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-sm transition-colors ${
                                        checked
                                          ? 'border-primary bg-primary/5 font-medium'
                                          : 'border-border hover:bg-muted/40'
                                      } ${opt.isAvailable === false ? 'opacity-50 cursor-not-allowed' : ''}`}
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <Checkbox
                                          checked={checked}
                                          disabled={opt.isAvailable === false}
                                          onCheckedChange={() => toggleOptionSelection(group, opt)}
                                        />
                                        <span>{opt.name}</span>
                                      </div>
                                      <span className="text-xs text-muted-foreground">
                                        +₹{Number(opt.priceInr || 0).toFixed(0)}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}

                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        Special cooking / packing instructions (optional)
                      </Label>
                      <Input
                        value={specialNote}
                        onChange={(e) => setSpecialNote(e.target.value)}
                        placeholder="e.g. Less spicy, extra napkins..."
                      />
                    </div>
                  </div>
                </ScrollArea>
              )}

              {!customLoading && (
                <>
                  <Separator />

                  {customError && (
                    <Alert variant="destructive">
                      <AlertDescription className="text-xs">{customError}</AlertDescription>
                    </Alert>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 rounded-lg border p-1">
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                      >
                        <HugeiconsIcon icon={Remove01Icon} className="size-3.5" />
                      </Button>
                      <span className="w-6 text-center text-sm font-bold">{modalQty}</span>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        onClick={() => setModalQty((q) => q + 1)}
                      >
                        <HugeiconsIcon icon={Add01Icon} className="size-3.5" />
                      </Button>
                    </div>

                    <Button
                      className="flex-1"
                      disabled={
                        customItem.isInStock === false || customItem.outletIsAvailable === false
                      }
                      onClick={async () => {
                        if (Array.isArray(customItem.optionGroups)) {
                          for (const g of customItem.optionGroups) {
                            const minReq = Number(g.minSelections || (g.isRequired ? 1 : 0));
                            const chosen = (selectedOptions[g.id] || []).length;
                            if (minReq > 0 && chosen < minReq) {
                              setCustomError(
                                `Please select at least ${minReq} option${minReq > 1 ? 's' : ''} for "${g.name}".`,
                              );
                              return;
                            }
                          }
                        }
                        setCustomError(null);
                        const flatOptions = Object.values(selectedOptions).flat();
                        const item = customItem;
                        setCustomItem(null);
                        await performAddToCart(item.id, item.name, modalQty, {
                          variantId: selectedVariantId || undefined,
                          selectedOptions: flatOptions.length > 0 ? flatOptions : undefined,
                          specialInstructions: specialNote.trim() || undefined,
                        });
                      }}
                    >
                      {customItem.isInStock === false || customItem.outletIsAvailable === false
                        ? 'Out of Stock'
                        : `Add to Cart • ₹${(modalComputedUnitPrice * modalQty).toFixed(0)}`}
                    </Button>
                  </div>
                </>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Different Outlet Cart Replacement AlertDialog */}
      <AlertDialog open={Boolean(replacePrompt)} onOpenChange={(o) => !o && setReplacePrompt(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace items in cart?</AlertDialogTitle>
            <AlertDialogDescription>
              Your cart currently contains items from{' '}
              <strong>{cart?.outlet?.name || 'another store'}</strong>. Clear it to add{' '}
              <strong>{replacePrompt?.itemName}</strong> from{' '}
              <strong>{outlet?.outletName || 'this store'}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setReplacePrompt(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!replacePrompt) return;
                const p = replacePrompt;
                setReplacePrompt(null);
                await performAddToCart(p.itemId, p.itemName, p.qty, {
                  variantId: p.variantId,
                  selectedOptions: p.selectedOptions,
                  specialInstructions: p.specialInstructions,
                  replaceCart: true,
                });
              }}
            >
              Replace Cart &amp; Add
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CartSheet
        open={cartSheetOpen}
        onOpenChange={setCartSheetOpen}
        isAuthenticated={Boolean(user?.id)}
      />
    </div>
  );
}

export default function StoreCatalogPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
          <Skeleton className="h-48 w-full rounded-2xl" />
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-60 rounded-2xl" />
            <Skeleton className="h-60 rounded-2xl" />
            <Skeleton className="h-60 rounded-2xl" />
          </div>
        </div>
      }
    >
      <StoreCatalogContent />
    </Suspense>
  );
}
