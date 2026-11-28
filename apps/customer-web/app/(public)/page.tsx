'use client';

import { CartSheet } from '@/components/CartSheet';
import { DbMediaImage } from '@/components/DbMediaImage';
import { SubscribeButton, formatSubscriberCount } from '@/components/SubscribeButton';
import { VegIndicator, formatVerticalLabel } from '@/components/VegBadge';
import { customerApi, inferVerticalFromMerchantType } from '@/lib/api';
import {
  isUnauthenticatedError,
  redirectToLoginForProduct,
  redirectToLoginWithFavorite,
  useAutoApplyFavorite,
} from '@/lib/favorite-intent';
import {
  getItemImage,
  getItemPrice,
  getOutletId,
  getOutletName,
  isOutletOpen,
  normalizeOutlet,
  pickUniqueImageItems,
} from '@/lib/media-helpers';
import { storeHref } from '@/lib/store-ref';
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
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  HugeiconsIcon,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast,
} from '@allgo/ui';
import {
  Add01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  Clock01Icon,
  FavouriteIcon,
  Location01Icon,
  PackageIcon,
  Remove01Icon,
  Search01Icon,
  StarIcon,
  Store01Icon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

const SORT_LABELS: Record<string, string> = {
  recommended: 'Recommended',
  fastest: 'Fastest Delivery',
  top_rated: 'Top Rated',
};

function pickVariedItems<T>(arr: T[], count: number): T[] {
  if (arr.length <= count) return arr;
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, count);
}

function CustomerStorefrontContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const urlVertical = searchParams.get('vertical') || 'ALL';

  const [vertical, setVertical] = useState<string>(urlVertical);
  const [outlets, setOutlets] = useState<any[]>([]);
  const [dbCategories, setDbCategories] = useState<any[]>([]);
  const [outletItemsMap, setOutletItemsMap] = useState<Record<string, any[]>>({});
  const [outletPreviewMap, setOutletPreviewMap] = useState<
    Record<string, { primary: string | null; gallery: string[] }>
  >({});
  const [featuredItems, setFeaturedItems] = useState<any[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [subscriptionsList, setSubscriptionsList] = useState<any[]>([]);
  const [subscribedIds, setSubscribedIds] = useState<Set<string>>(new Set());
  const [recentlyViewed, setRecentlyViewed] = useState<any[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [cartSheetOpen, setCartSheetOpen] = useState(false);

  const [openOnly, setOpenOnly] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'recommended' | 'fastest' | 'top_rated'>('recommended');

  const [productDisplayLimit, setProductDisplayLimit] = useState(8);
  const [outletDisplayLimit, setOutletDisplayLimit] = useState(6);
  const [loadingMore, setLoadingMore] = useState(false);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);

  const [heroApi, setHeroApi] = useState<CarouselApi>();
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cartNotice, setCartNotice] = useState<{
    text: string;
    isError?: boolean;
    customizeHref?: string;
  } | null>(null);
  const [replacePrompt, setReplacePrompt] = useState<{
    outletId: string;
    itemId: string;
    itemName: string;
  } | null>(null);

  useEffect(() => {
    setVertical(urlVertical);
  }, [urlVertical]);

  useEffect(() => {
    if (!heroApi) return;
    const onSelect = () => setHeroSlideIndex(heroApi.selectedScrollSnap());
    onSelect();
    heroApi.on('select', onSelect);
    heroApi.on('reInit', onSelect);
    return () => {
      heroApi.off('select', onSelect);
      heroApi.off('reInit', onSelect);
    };
  }, [heroApi]);

  const refreshCartAndPersonalization = useCallback(async () => {
    try {
      const me = await customerApi.getMe().catch(() => null);
      if (!me?.id) {
        setCart(null);
        setFavoriteIds(new Set());
        setSubscriptionsList([]);
        setSubscribedIds(new Set());
        setRecentlyViewed([]);
        return;
      }
      const [cartData, favs, subs, recent] = await Promise.all([
        customerApi.getCart().catch(() => null),
        customerApi.getFavorites().catch(() => []),
        customerApi.listSubscriptions().catch(() => []),
        customerApi.getRecentlyViewed().catch(() => []),
      ]);
      setCart(cartData);
      setFavoriteIds(
        new Set(
          (Array.isArray(favs) ? favs : []).map((f: any) => f.id || f.outletId || f.outlet_id),
        ),
      );
      const subArr = Array.isArray(subs) ? subs : [];
      setSubscriptionsList(subArr);
      setSubscribedIds(new Set(subArr.map((s: any) => s.targetId).filter(Boolean)));
      setRecentlyViewed(Array.isArray(recent) ? recent : []);
    } catch {
      // Unauthenticated visitor — storefront remains fully browsable
    }
  }, []);

  useEffect(() => {
    void refreshCartAndPersonalization();
    const onCart = () => {
      customerApi
        .getCart()
        .then((c) => setCart(c))
        .catch(() => {});
    };
    window.addEventListener('allgo:cart-updated', onCart);
    return () => window.removeEventListener('allgo:cart-updated', onCart);
  }, [refreshCartAndPersonalization]);

  useEffect(() => {
    const targetVerticals = vertical === 'ALL' ? ['FOOD', 'GROCERY', 'HOME_MADE'] : [vertical];
    Promise.all(targetVerticals.map((v) => customerApi.getDiscoveryCategories(v).catch(() => [])))
      .then((groups) => {
        const map = new Map<string, any>();
        for (const list of groups) {
          for (const cat of Array.isArray(list) ? list : []) {
            if (cat?.name && !map.has(cat.name)) {
              map.set(cat.name, cat);
            }
          }
        }
        setDbCategories(Array.from(map.values()).slice(0, 10));
      })
      .catch(() => {});
  }, [vertical]);

  const loadStorefront = useCallback(async (selectedVertical: string, searchQ: string) => {
    setLoading(true);
    setError(null);
    try {
      const buildPreviewMap = (itemsByOutlet: Record<string, any[]>, list: any[]) => {
        const previews: Record<string, { primary: string | null; gallery: string[] }> = {};
        for (const o of list) {
          const oId = getOutletId(o);
          const direct =
            o.bannerUrl ||
            o.banner_url ||
            o.logoUrl ||
            o.logo_url ||
            o.imageUrl ||
            o.image_url ||
            null;
          const items = itemsByOutlet[oId] || [];
          const itemImgs = items
            .map((it) => getItemImage(it))
            .filter((u): u is string => Boolean(u));
          const uniqueImgs = Array.from(new Set(direct ? [direct, ...itemImgs] : itemImgs));
          const varied = pickVariedItems(uniqueImgs, Math.min(uniqueImgs.length, 4));
          previews[oId] = {
            primary: varied[0] || null,
            gallery: varied.slice(0, 3),
          };
        }
        return previews;
      };

      if (searchQ.trim()) {
        const res = await customerApi.searchDiscovery(searchQ.trim(), selectedVertical);
        const rawOutlets = Array.isArray(res?.results?.outlets)
          ? res.results.outlets
          : Array.isArray(res?.outlets)
            ? res.outlets
            : [];
        const rawItems = Array.isArray(res?.results?.items)
          ? res.results.items
          : Array.isArray(res?.items)
            ? res.items
            : [];

        const foundOutlets = rawOutlets.map(normalizeOutlet);
        const foundItems = rawItems.map((it: any) => ({
          ...it,
          outletId: it.outletId || it.outlet_id,
          outletName: it.outletName || it.outlet_name || 'AllGo Partner',
          verticalType: it.verticalType || it.vertical_type || 'FOOD',
        }));

        const byOutlet: Record<string, any[]> = {};
        for (const it of foundItems) {
          const oId = it.outletId;
          if (!oId) continue;
          if (!byOutlet[oId]) byOutlet[oId] = [];
          byOutlet[oId]!.push(it);
        }

        // Fetch and merge any outlets referenced by matched items that weren't in foundOutlets
        const knownOutletIds = new Set(foundOutlets.map((o: any) => getOutletId(o)));
        const missingOutletIds = Object.keys(byOutlet).filter(
          (id) => id && !knownOutletIds.has(id),
        );
        let mergedOutlets = foundOutlets;
        if (missingOutletIds.length > 0) {
          const fetchedMissing = await Promise.all(
            missingOutletIds.slice(0, 12).map(async (id) => {
              const details = await customerApi.getOutletDetails(id).catch(() => null);
              if (details) return normalizeOutlet(details);
              const sample = byOutlet[id]?.[0];
              return normalizeOutlet({
                id,
                outletId: id,
                outletName: sample?.outletName || 'AllGo Partner',
                verticalType: sample?.verticalType || 'FOOD',
                isOpen: true,
              });
            }),
          );
          mergedOutlets = [...foundOutlets, ...fetchedMissing.filter(Boolean)];
        }

        setOutlets(mergedOutlets);
        setFeaturedItems(foundItems);
        setOutletItemsMap(byOutlet);
        setOutletPreviewMap(buildPreviewMap(byOutlet, mergedOutlets));
      } else {
        const outletList = (await customerApi.listOutlets(selectedVertical)).map(normalizeOutlet);
        setOutlets(outletList);

        // Load real products from active database outlets so every shelf & store card shows varied DB imagery
        const sampleOutlets = outletList.slice(0, 16);
        const batches = await Promise.all(
          sampleOutlets.map(async (o) => {
            const oId = getOutletId(o);
            const oName = getOutletName(o);
            const vType = o.verticalType || inferVerticalFromMerchantType(o.merchantType);
            try {
              const prodRes = await customerApi.getOutletProducts(oId);
              const items = Array.isArray(prodRes?.items)
                ? prodRes.items
                : Array.isArray(prodRes)
                  ? prodRes
                  : [];
              return {
                oId,
                items: items.map((it: any) => ({
                  ...it,
                  outletId: it.outletId || it.outlet_id || oId,
                  outletName: it.outletName || it.outlet_name || oName,
                  verticalType: it.verticalType || it.vertical_type || vType,
                })),
              };
            } catch {
              return { oId, items: [] };
            }
          }),
        );

        const nextMap: Record<string, any[]> = {};
        const merged: any[] = [];
        for (const b of batches) {
          nextMap[b.oId] = b.items;
          merged.push(...b.items);
        }
        setOutletItemsMap(nextMap);
        setOutletPreviewMap(buildPreviewMap(nextMap, outletList));
        setFeaturedItems(pickVariedItems(merged, Math.min(merged.length, 24)));
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load stores right now. Please try again.');
      setOutlets([]);
      setFeaturedItems([]);
      setOutletPreviewMap({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setProductDisplayLimit(8);
    setOutletDisplayLimit(6);
    void loadStorefront(vertical, urlQuery);
  }, [vertical, urlQuery, loadStorefront]);

  // Filtered products & outlets
  const visibleProducts = useMemo(() => {
    return featuredItems.filter((it) => {
      if (vegOnly && (it.isVeg === false || it.is_veg === false)) return false;
      return true;
    });
  }, [featuredItems, vegOnly]);

  const visibleOutlets = useMemo(() => {
    const filtered = outlets.filter((o) => {
      if (openOnly && !isOutletOpen(o)) return false;
      if (vegOnly) {
        const oId = getOutletId(o);
        const oItems = outletItemsMap[oId];
        if (Array.isArray(oItems) && oItems.length > 0) {
          const hasAnyVeg = oItems.some((it) => it.isVeg !== false && it.is_veg !== false);
          if (!hasAnyVeg) return false;
        }
      }
      return true;
    });
    if (sortBy === 'fastest') {
      return [...filtered].sort(
        (a, b) =>
          Number(a.defaultPrepTimeMinutes || a.estimatedDeliveryMins || 25) -
          Number(b.defaultPrepTimeMinutes || b.estimatedDeliveryMins || 25),
      );
    }
    if (sortBy === 'top_rated') {
      return [...filtered].sort((a, b) => Number(b.rating || 4.4) - Number(a.rating || 4.4));
    }
    return filtered;
  }, [outlets, openOnly, vegOnly, outletItemsMap, sortBy]);

  const hasMoreItems =
    productDisplayLimit < visibleProducts.length || outletDisplayLimit < visibleOutlets.length;

  useEffect(() => {
    const el = bottomSentinelRef.current;
    if (!el || loading || !hasMoreItems) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setLoadingMore(true);
          setTimeout(() => {
            setProductDisplayLimit((n) => n + 8);
            setOutletDisplayLimit((n) => n + 6);
            setLoadingMore(false);
          }, 280);
        }
      },
      { rootMargin: '160px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, hasMoreItems]);

  const cartItemByItemId = useMemo(() => {
    const map = new Map<string, any>();
    if (Array.isArray(cart?.items)) {
      for (const ci of cart.items) {
        map.set(ci.itemId, ci);
      }
    }
    return map;
  }, [cart]);

  const handleQuickAdd = async (
    outletId: string,
    itemId: string,
    itemName: string,
    replaceCart = false,
  ) => {
    setCartNotice(null);
    const currentOutletId = cart?.outlet?.id || cart?.items?.[0]?.outletId;
    if (
      !replaceCart &&
      currentOutletId &&
      currentOutletId !== outletId &&
      cart?.items?.length > 0
    ) {
      setReplacePrompt({ outletId, itemId, itemName });
      return;
    }

    try {
      const updated = await customerApi.addToCart(outletId, itemId, 1, {
        replaceCartIfDifferentOutlet: replaceCart,
      });
      setCart(updated);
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
      const needsCustomization = /variant|option|custom|required/i.test(msg);
      if (needsCustomization) {
        const href = storeHref(outletId, itemId);
        setCartNotice({
          text: `"${itemName}" requires choosing a size or add-on before adding to cart.`,
          isError: true,
          customizeHref: href,
        });
        toast.add({
          title: 'Customization required',
          description: `Choose options for "${itemName}" in the store menu.`,
          type: 'info',
          timeout: 4000,
        });
      } else {
        setCartNotice({ text: msg, isError: true });
        toast.add({
          title: 'Could not add item',
          description: msg,
          type: 'error',
          timeout: 4000,
        });
      }
    }
  };

  const handleUpdateQty = async (cartItemId: string, nextQty: number) => {
    try {
      const updated =
        nextQty <= 0
          ? await customerApi.removeCartItem(cartItemId)
          : await customerApi.updateCartItem(cartItemId, nextQty);
      setCart(updated);
    } catch (err: any) {
      const msg = err?.message || 'Unable to update cart quantity.';
      setCartNotice({ text: msg, isError: true });
      toast.add({ title: 'Cart error', description: msg, type: 'error', timeout: 4000 });
    }
  };

  useAutoApplyFavorite((favOutletId) => {
    setFavoriteIds((prev) => new Set(prev).add(favOutletId));
  });

  const handleToggleFavorite = async (outletId: string) => {
    try {
      const res = await customerApi.toggleFavorite(outletId);
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (res.isFavorite) next.add(outletId);
        else next.delete(outletId);
        return next;
      });
      toast.add({
        title: res.isFavorite ? 'Store saved' : 'Removed from saved stores',
        type: 'success',
        timeout: 2500,
      });
    } catch {
      redirectToLoginWithFavorite(router, outletId);
    }
  };

  const handleVerticalChange = (nextVertical: string) => {
    setVertical(nextVertical);
    const params = new URLSearchParams(searchParams.toString());
    if (nextVertical === 'ALL') params.delete('vertical');
    else params.set('vertical', nextVertical);
    const qs = params.toString();
    router.replace(qs ? `/?${qs}` : '/');
  };

  // Amazon-style 2x2 Merchandising Quad Collections derived strictly from real DB products
  const quadCollections = useMemo(() => {
    if (visibleProducts.length < 2) return [];
    const under199 = visibleProducts.filter(
      (it) => getItemPrice(it) > 0 && getItemPrice(it) <= 199,
    );
    const quickMart = visibleProducts.filter((it) => it.verticalType === 'GROCERY');
    const restaurantPicks = visibleProducts.filter((it) => it.verticalType === 'FOOD');
    const vegSpecials = visibleProducts.filter((it) => it.isVeg !== false && it.is_veg !== false);
    const topPicks = visibleProducts;

    const candidates = [
      {
        title: 'Pocket-friendly picks under ₹199',
        cta: 'Browse deals',
        items: pickUniqueImageItems(under199, 4),
        href: '/search',
        onCtaClick: undefined as (() => void) | undefined,
      },
      {
        title: 'Quick Mart daily essentials',
        cta: 'Shop Quick Mart',
        items: pickUniqueImageItems(quickMart, 4),
        href: '/?vertical=GROCERY',
        onCtaClick: undefined as (() => void) | undefined,
      },
      {
        title: 'Hot meals & restaurant favorites',
        cta: 'Explore restaurants',
        items: pickUniqueImageItems(restaurantPicks, 4),
        href: '/?vertical=FOOD',
        onCtaClick: undefined as (() => void) | undefined,
      },
      {
        title: 'Pure Veg & fresh picks',
        cta: 'Filter Pure Veg',
        items: pickUniqueImageItems(vegSpecials, 4),
        href: undefined,
        onCtaClick: () => setVegOnly(true),
      },
      {
        title: 'Trending across neighborhood stores',
        cta: 'Browse all stores',
        items: pickUniqueImageItems(topPicks, 4),
        href: '#popular-stores',
        onCtaClick: undefined as (() => void) | undefined,
      },
    ];

    return candidates.filter((g) => g.items.length >= 2).slice(0, 4);
  }, [visibleProducts]);

  const quadGridClass =
    quadCollections.length === 1
      ? 'grid gap-4 grid-cols-1'
      : quadCollections.length === 2
        ? 'grid gap-4 sm:grid-cols-2'
        : quadCollections.length === 3
          ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'
          : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4';

  const getOutletDbPreview = useCallback(
    (outlet: any): { primary: string | null; gallery: string[] } => {
      const oId = getOutletId(outlet);
      if (outletPreviewMap[oId]) {
        return outletPreviewMap[oId]!;
      }
      const direct =
        outlet.bannerUrl ||
        outlet.banner_url ||
        outlet.logoUrl ||
        outlet.logo_url ||
        outlet.imageUrl ||
        outlet.image_url ||
        null;
      const items = outletItemsMap[oId] || [];
      const itemImgs = items.map((it) => getItemImage(it)).filter((u): u is string => Boolean(u));
      const uniqueImgs = Array.from(new Set(direct ? [direct, ...itemImgs] : itemImgs));
      return {
        primary: uniqueImgs[0] || null,
        gallery: uniqueImgs.slice(0, 3),
      };
    },
    [outletItemsMap, outletPreviewMap],
  );

  // Flipkart-style DB-driven Hero Carousel slides
  const heroSlides = useMemo(() => {
    const pool = visibleOutlets.length > 0 ? visibleOutlets : outlets;
    return pool.slice(0, 5).map((outlet) => {
      const id = getOutletId(outlet);
      const preview = getOutletDbPreview(outlet);
      const items = outletItemsMap[id] || [];
      return {
        outlet,
        id,
        name: getOutletName(outlet),
        verticalLabel: formatVerticalLabel(outlet.verticalType || outlet.merchantType),
        imageUrl: preview.primary,
        sampleItems: items.slice(0, 3),
        prepMins: outlet.defaultPrepTimeMinutes || outlet.estimatedDeliveryMins || 25,
        rating: Number(outlet.rating || 4.5).toFixed(1),
      };
    });
  }, [visibleOutlets, outlets, getOutletDbPreview, outletItemsMap]);

  const heroPrimaryImg = heroSlides[0]?.imageUrl || null;
  const spotlightPool = visibleOutlets.length > 0 ? visibleOutlets : outlets;
  const spotlightOutlet =
    spotlightPool.find(
      (o) =>
        getOutletId(o) !== heroSlides[0]?.id && getOutletDbPreview(o).primary !== heroPrimaryImg,
    ) ||
    spotlightPool[1] ||
    spotlightPool[0];
  const spotlightPreview = spotlightOutlet
    ? getOutletDbPreview(spotlightOutlet)
    : { primary: null, gallery: [] };

  const cartItemCount = Array.isArray(cart?.items)
    ? cart.items.reduce((sum: number, i: any) => sum + Number(i.quantity || 1), 0)
    : 0;
  const cartTotal = Number(
    cart?.pricing?.finalPayableAmountInr ?? cart?.pricing?.itemsSubtotalInr ?? 0,
  );

  return (
    <div className="bg-muted/25">
      <main className="mx-auto flex max-w-7xl flex-col gap-4 sm:gap-5 px-3 py-4 sm:px-6 sm:py-5">
        {/* Live DB Categories Filter Rail */}
        <section className="flex items-center gap-2 overflow-x-auto no-scrollbar rounded-2xl border border-border bg-background px-2.5 py-2 sm:px-3 sm:py-2.5 shadow-xs">
          <button
            type="button"
            onClick={() => {
              handleVerticalChange('ALL');
              if (urlQuery) router.push('/');
            }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              !urlQuery && vertical === 'ALL'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'bg-muted/60 text-foreground hover:bg-muted'
            }`}
          >
            <HugeiconsIcon icon={Store01Icon} className="size-3.5" strokeWidth={2} />
            <span>All Picks</span>
          </button>

          {dbCategories.map((cat) => {
            const active = urlQuery.toLowerCase() === String(cat.name || '').toLowerCase();
            return (
              <button
                key={cat.id || cat.name}
                type="button"
                onClick={() => {
                  const params = new URLSearchParams({ q: cat.name });
                  if (vertical !== 'ALL') params.set('vertical', vertical);
                  router.push(`/search?${params.toString()}`);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-primary bg-primary/10 text-primary font-semibold'
                    : 'border-border bg-background hover:bg-muted text-foreground'
                }`}
              >
                <span>{cat.name}</span>
              </button>
            );
          })}

          <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/15 transition-colors whitespace-nowrap"
            >
              <HugeiconsIcon icon={PackageIcon} className="size-3.5" strokeWidth={2} />
              <span>Track Orders</span>
            </Link>
          </div>
        </section>

        {/* Active Search Results Banner */}
        {urlQuery && (
          <Card size="sm" className="p-4 gap-2 bg-background">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <HugeiconsIcon icon={Search01Icon} className="size-4 text-primary" />
                  <h1 className="text-base font-bold tracking-tight sm:text-lg">
                    Search results for &quot;{urlQuery}&quot;
                  </h1>
                </div>
                <p className="text-xs text-muted-foreground">
                  {loading
                    ? 'Searching neighborhood menus and catalogs...'
                    : `Found ${visibleProducts.length} matching item${visibleProducts.length === 1 ? '' : 's'} across ${visibleOutlets.length} store${visibleOutlets.length === 1 ? '' : 's'}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {vertical !== 'ALL' && (
                  <Button size="xs" variant="secondary" onClick={() => handleVerticalChange('ALL')}>
                    {formatVerticalLabel(vertical)} ✕
                  </Button>
                )}
                {vegOnly && (
                  <Button size="xs" variant="secondary" onClick={() => setVegOnly(false)}>
                    Pure Veg ✕
                  </Button>
                )}
                {openOnly && (
                  <Button size="xs" variant="secondary" onClick={() => setOpenOnly(false)}>
                    Open Now ✕
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setVegOnly(false);
                    setOpenOnly(false);
                    router.push(vertical !== 'ALL' ? `/?vertical=${vertical}` : '/');
                  }}
                >
                  Clear Search
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Dismissible Action Alert */}
        {cartNotice && (
          <Alert variant={cartNotice.isError ? 'destructive' : 'default'}>
            <AlertTitle>{cartNotice.isError ? 'Action required' : 'Cart updated'}</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-2">
              <span>{cartNotice.text}</span>
              {cartNotice.customizeHref ? (
                <Button
                  nativeButton={false}
                  size="xs"
                  variant="outline"
                  render={<Link href={cartNotice.customizeHref} />}
                >
                  Choose Options
                </Button>
              ) : cartNotice.isError ? (
                <Button
                  nativeButton={false}
                  size="xs"
                  variant="outline"
                  render={<Link href="/login" />}
                >
                  Sign In
                </Button>
              ) : (
                <Button nativeButton={false} size="xs" render={<Link href="/checkout" />}>
                  View Cart ({cartItemCount})
                </Button>
              )}
            </AlertDescription>
            <AlertAction>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Dismiss notice"
                onClick={() => setCartNotice(null)}
              >
                <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
              </Button>
            </AlertAction>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Unable to load storefront</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-2">
              <span>{error}</span>
              <Button
                size="xs"
                variant="outline"
                onClick={() => void loadStorefront(vertical, urlQuery)}
              >
                Try Again
              </Button>
            </AlertDescription>
            <AlertAction>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Dismiss error"
                onClick={() => setError(null)}
              >
                <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
              </Button>
            </AlertAction>
          </Alert>
        )}

        {/* Loading Skeletons for Hero Carousel, Spotlight, Recommended Cards & Top Picks */}
        {loading && (
          <div className="space-y-6">
            {!urlQuery && (
              <>
                <div className="grid gap-4 lg:grid-cols-3">
                  <Skeleton className="h-[270px] w-full rounded-2xl lg:col-span-2" />
                  <Card className="pt-0 pb-4 gap-0 overflow-hidden">
                    <Skeleton className="h-44 w-full rounded-none" />
                    <CardHeader className="p-4 pb-0 space-y-2">
                      <Skeleton className="h-5 w-2/3" />
                      <Skeleton className="h-3.5 w-1/2" />
                    </CardHeader>
                  </Card>
                </div>

                {/* Recommended Merchandising Quad Card Skeletons */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[1, 2, 3, 4].map((q) => (
                    <Card key={q} className="p-4 gap-3 overflow-hidden">
                      <Skeleton className="h-5 w-4/5" />
                      <div className="grid grid-cols-2 gap-2.5">
                        {[1, 2, 3, 4].map((tile) => (
                          <div key={tile} className="space-y-1.5">
                            <Skeleton className="aspect-square w-full rounded-lg" />
                            <Skeleton className="h-3 w-3/4" />
                            <Skeleton className="h-3 w-1/3" />
                          </div>
                        ))}
                      </div>
                      <Skeleton className="h-3.5 w-24" />
                    </Card>
                  ))}
                </div>
              </>
            )}

            {/* Recommended Items Card Skeletons */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Skeleton className="h-6 w-52" />
                <Skeleton className="h-3.5 w-72" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((idx) => (
                  <Card key={idx} className="pt-0 pb-4 gap-0 overflow-hidden">
                    <Skeleton className="h-40 w-full rounded-none" />
                    <CardHeader className="p-4 pb-2 space-y-2">
                      <Skeleton className="h-3 w-24" />
                      <Skeleton className="h-4 w-4/5" />
                      <Skeleton className="h-3 w-full" />
                    </CardHeader>
                    <CardContent className="flex items-center justify-between px-4 pt-1 pb-0">
                      <Skeleton className="h-5 w-12" />
                      <Skeleton className="h-8 w-16 rounded-lg" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Flipkart-style DB-driven Hero Carousel + Spotlight Store */}
        {!urlQuery && !loading && heroSlides.length > 0 && (
          <section className="grid gap-4 lg:grid-cols-3 lg:items-stretch">
            <div className="lg:col-span-2">
              <Carousel
                setApi={setHeroApi}
                opts={{ loop: heroSlides.length > 1 }}
                className="h-full overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
              >
                <CarouselContent className="-ms-0 h-full">
                  {heroSlides.map((slide) => (
                    <CarouselItem key={slide.id} className="ps-0 h-full">
                      <div className="grid h-full min-h-67.5 sm:grid-cols-5">
                        <div className="flex flex-col justify-between bg-linear-to-br from-primary via-primary/95 to-primary/85 p-5 pb-16 text-primary-foreground sm:col-span-3 sm:p-7 sm:pb-12">
                          <div>
                            <div className="mb-2.5 flex flex-wrap items-center gap-2">
                              <Badge variant="secondary" className="gap-1 font-medium">
                                <HugeiconsIcon icon={Store01Icon} className="size-3" />
                                <span>{slide.verticalLabel}</span>
                              </Badge>
                              <Badge
                                variant="outline"
                                className="border-primary-foreground/30 text-primary-foreground text-[10px] whitespace-nowrap"
                              >
                                ★ {slide.rating} • ~{slide.prepMins} mins
                              </Badge>
                            </div>
                            <h1 className="text-xl font-bold tracking-tight sm:text-2xl lg:text-3xl line-clamp-2">
                              {slide.name}
                            </h1>
                            <p className="mt-2 text-xs sm:text-sm text-primary-foreground/85 leading-relaxed line-clamp-2">
                              {slide.sampleItems.length > 0
                                ? `Featuring ${slide.sampleItems.map((it: any) => it.name).join(', ')} — delivered fresh from ${slide.outlet.zoneName || 'your neighborhood'}.`
                                : `Hot meals, 15-min groceries & neighborhood favorites across ${outlets.length} active AllGo outlets.`}
                            </p>
                          </div>

                          <div className="mt-5 flex flex-wrap items-center gap-2.5">
                            <Button
                              nativeButton={false}
                              variant="secondary"
                              size="sm"
                              className="gap-1.5 font-semibold"
                              render={<Link href={storeHref(slide.id)} />}
                            >
                              <span>Explore Store &amp; Add Items</span>
                              <HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
                            </Button>
                            <Button
                              nativeButton={false}
                              variant="outline"
                              size="sm"
                              className="gap-1.5 border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10"
                              render={<Link href="/search" />}
                            >
                              <HugeiconsIcon icon={Search01Icon} className="size-4" />
                              <span>Browse Catalog</span>
                            </Button>
                          </div>
                        </div>

                        <Link
                          href={storeHref(slide.id)}
                          className="relative order-first sm:order-last block h-40 sm:h-auto sm:col-span-2 bg-muted/40 overflow-hidden"
                        >
                          <DbMediaImage
                            src={slide.imageUrl}
                            alt={slide.name}
                            category={slide.verticalLabel}
                            className="transition-transform duration-500 hover:scale-105"
                          />
                        </Link>
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                {heroSlides.length > 1 && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-3 flex items-center justify-between px-4 sm:px-6">
                    <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-background/85 px-2.5 py-1.5 shadow-xs backdrop-blur-xs">
                      {heroSlides.map((slide, idx) => (
                        <button
                          key={`dot-${slide.id}`}
                          type="button"
                          aria-label={`Go to slide ${idx + 1}`}
                          onClick={() => heroApi?.scrollTo(idx)}
                          className={`h-1.5 rounded-full transition-all ${
                            heroSlideIndex === idx
                              ? 'w-5 bg-primary'
                              : 'w-1.5 bg-muted-foreground/40 hover:bg-muted-foreground'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="pointer-events-auto flex items-center gap-1.5">
                      <CarouselPrevious className="static translate-y-0 size-7 bg-background/90 shadow-xs" />
                      <CarouselNext className="static translate-y-0 size-7 bg-background/90 shadow-xs" />
                    </div>
                  </div>
                )}
              </Carousel>
            </div>

            {spotlightOutlet && (
              <Link
                href={storeHref(spotlightOutlet.outletId || spotlightOutlet.id)}
                className="group block h-full"
              >
                <Card className="pt-0 pb-4 gap-0 flex h-full flex-col justify-between overflow-hidden transition-shadow hover:shadow-md">
                  <div className="relative h-44 w-full overflow-hidden border-b bg-muted/40">
                    <DbMediaImage
                      src={spotlightPreview.primary}
                      alt={spotlightOutlet.outletName || spotlightOutlet.name || 'Spotlight Store'}
                      category={formatVerticalLabel(
                        spotlightOutlet.verticalType || spotlightOutlet.merchantType,
                      )}
                      className="transition-transform duration-300 group-hover:scale-105"
                    />
                    <Badge className="absolute left-3 top-3 shadow-xs">Store Spotlight</Badge>
                  </div>
                  <CardHeader className="p-4 pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base line-clamp-1">
                        {spotlightOutlet.outletName || spotlightOutlet.name}
                      </CardTitle>
                      <Badge
                        variant={spotlightOutlet.isOpen === false ? 'secondary' : 'outline'}
                        className="shrink-0 text-[10px]"
                      >
                        {spotlightOutlet.isOpen === false ? 'Closed' : 'Open Now'}
                      </Badge>
                    </div>
                    <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <HugeiconsIcon icon={Clock01Icon} className="size-3.5 shrink-0" />
                        <span>
                          {spotlightOutlet.defaultPrepTimeMinutes ||
                            spotlightOutlet.estimatedDeliveryMins ||
                            25}{' '}
                          mins
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-foreground whitespace-nowrap">
                        <HugeiconsIcon icon={StarIcon} className="size-3.5 text-amber-500" />
                        <span>{Number(spotlightOutlet.rating || 4.5).toFixed(1)}</span>
                      </span>
                      {spotlightOutlet.zoneName && (
                        <span className="truncate text-muted-foreground">
                          • {spotlightOutlet.zoneName}
                        </span>
                      )}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            )}
          </section>
        )}

        {/* Flipkart-style Personalized Recently Viewed Strip */}
        {/* From Your Subscriptions */}
        {!urlQuery && subscriptionsList.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-tight">
                  From Your Subscriptions
                </h2>
                <p className="text-xs text-muted-foreground">Channels &amp; stores you follow</p>
              </div>
              <Button
                nativeButton={false}
                variant="outline"
                size="sm"
                render={<Link href="/subscriptions" />}
              >
                Open Feed
              </Button>
            </div>
            <div className="flex items-center gap-3 overflow-x-auto pb-2 no-scrollbar">
              {subscriptionsList.slice(0, 10).map((sub) => (
                <Link
                  key={sub.id}
                  href={
                    sub.handle
                      ? `/@${sub.handle}`
                      : sub.primaryOutletId
                        ? storeHref(sub.primaryOutletId)
                        : '/subscriptions'
                  }
                  className="shrink-0 flex items-center gap-2.5 rounded-2xl border border-border/70 bg-card px-3 py-2.5 transition-colors hover:bg-accent/50"
                >
                  <div className="min-w-0 max-w-[160px]">
                    <p className="truncate text-xs font-semibold">
                      {sub.name} {sub.isVerified ? '✓' : ''}
                    </p>
                    <p className="truncate text-[10px] text-muted-foreground">
                      {sub.handle ? `@${sub.handle}` : 'Subscribed'} ·{' '}
                      {formatSubscriberCount(sub.subscriberCount || 0)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {!urlQuery && recentlyViewed.length > 0 && (
          <section className="rounded-2xl border border-border bg-primary/5 p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold tracking-tight">Recently viewed stores</h2>
              <span className="text-xs text-muted-foreground">Jump back in</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {recentlyViewed.slice(0, 4).map((store: any) => {
                const sId = store.id || store.outletId || store.outlet_id;
                const sName = store.outletName || store.outlet_name || 'AllGo Store';
                const sPreview = getOutletDbPreview({ id: sId, ...store });
                return (
                  <Link key={sId} href={storeHref(sId)} className="group">
                    <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-2.5 transition-shadow hover:shadow-sm">
                      <div className="size-14 shrink-0 overflow-hidden rounded-lg border bg-muted/30">
                        <DbMediaImage
                          src={sPreview.primary}
                          alt={sName}
                          category={formatVerticalLabel(store.merchantType || store.merchant_type)}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold group-hover:text-primary">
                          {sName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatVerticalLabel(store.merchantType || store.merchant_type)}
                        </p>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Amazon.in-style 2x2 Quad Merchandising Grid */}
        {!urlQuery && !loading && quadCollections.length > 0 && (
          <section className={quadGridClass}>
            {quadCollections.map((col) => (
              <Card
                key={col.title}
                className="p-4 gap-3 flex flex-col justify-between overflow-hidden"
              >
                <CardHeader className="p-0">
                  <CardTitle className="min-h-[2.5rem] text-sm font-bold leading-snug line-clamp-2">
                    {col.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2.5 p-0">
                  {col.items.slice(0, 4).map((item: any) => {
                    const oId = item.outletId || item.outlet_id;
                    const price = getItemPrice(item);
                    return (
                      <Link
                        key={`quad-${col.title}-${item.id}`}
                        href={oId ? storeHref(oId, item.id) : '/'}
                        className="group block space-y-1"
                      >
                        <div className="aspect-square w-full overflow-hidden rounded-lg border bg-muted/30">
                          <DbMediaImage
                            src={getItemImage(item)}
                            alt={item.name || 'Item'}
                            category={item.categoryName || item.category_name}
                            className="transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <p className="line-clamp-1 text-xs font-medium group-hover:text-primary">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-semibold text-muted-foreground">
                          ₹{price.toFixed(0)}
                        </p>
                      </Link>
                    );
                  })}
                </CardContent>
                <div className="pt-1">
                  {col.onCtaClick ? (
                    <button
                      type="button"
                      onClick={col.onCtaClick}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      <span>{col.cta}</span>
                      <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
                    </button>
                  ) : (
                    <Link
                      href={col.href || '/'}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      <span>{col.cta}</span>
                      <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
                    </Link>
                  )}
                </div>
              </Card>
            ))}
          </section>
        )}

        {/* Quick Vertical Tabs & Filters Bar */}
        <section className="flex flex-col gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              value={vertical}
              onValueChange={handleVerticalChange}
              className="w-full sm:w-auto"
            >
              <TabsList className="h-8 w-full overflow-x-auto no-scrollbar justify-start sm:w-auto">
                <TabsTrigger value="ALL" className="shrink-0 text-xs px-2.5">
                  All
                </TabsTrigger>
                <TabsTrigger value="FOOD" className="shrink-0 text-xs px-2.5">
                  Food
                </TabsTrigger>
                <TabsTrigger value="GROCERY" className="shrink-0 text-xs px-2.5">
                  Quick Mart
                </TabsTrigger>
                <TabsTrigger value="HOME_MADE" className="shrink-0 text-xs px-2.5">
                  Home Kitchen
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <Toggle
              size="sm"
              variant="outline"
              pressed={openOnly}
              onPressedChange={setOpenOnly}
              className="text-xs"
            >
              Open Now
            </Toggle>
            <Toggle
              size="sm"
              variant="outline"
              pressed={vegOnly}
              onPressedChange={setVegOnly}
              className="gap-1.5 text-xs"
            >
              <VegIndicator isVeg />
              <span>Pure Veg</span>
            </Toggle>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={sortBy}
              items={SORT_LABELS}
              onValueChange={(v) =>
                setSortBy((v as 'recommended' | 'fastest' | 'top_rated') || 'recommended')
              }
            >
              <SelectTrigger className="h-8 w-full sm:w-[160px] text-xs">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SORT_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {urlQuery && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>
                  Results for <strong className="text-foreground">&quot;{urlQuery}&quot;</strong>
                </span>
                <Link href="/" className="font-semibold text-primary hover:underline">
                  Clear
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Trending Products & Dishes Shelf */}
        {!loading && visibleProducts.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg font-bold tracking-tight sm:text-xl">
                  {urlQuery
                    ? `Dishes & Products matching "${urlQuery}"`
                    : 'Top Picks & Popular Items'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Quick-add directly to your cart from verified neighborhood outlets
                </p>
              </div>
              <Badge variant="outline" className="shrink-0 whitespace-nowrap text-xs">
                {visibleProducts.length} items
              </Badge>
            </div>

            <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {visibleProducts.slice(0, productDisplayLimit).map((item) => {
                const price = getItemPrice(item);
                const basePrice = Number(item.basePriceInr ?? item.base_price_inr ?? price);
                const hasDiscount = basePrice > price && price > 0;
                const imgSrc = getItemImage(item);
                const oId = item.outletId || item.outlet_id;
                const cartMatch = cartItemByItemId.get(item.id);

                return (
                  <Card
                    key={`${oId}-${item.id}`}
                    className="group py-0 gap-0 flex flex-row sm:flex-col justify-between overflow-hidden transition-shadow hover:shadow-md"
                  >
                    <Link
                      href={oId ? storeHref(oId, item.id) : '/'}
                      className="block w-28 min-h-28 shrink-0 sm:w-full sm:h-40 overflow-hidden border-r sm:border-r-0 sm:border-b bg-muted/30"
                    >
                      <DbMediaImage
                        src={imgSrc}
                        alt={item.name || 'Product'}
                        category={
                          item.categoryName ||
                          item.category_name ||
                          formatVerticalLabel(item.verticalType)
                        }
                        className="transition-transform duration-300 group-hover:scale-105"
                      />
                    </Link>

                    <div className="flex flex-1 min-w-0 flex-col justify-between p-3 sm:p-4 sm:gap-2">
                      <CardHeader className="p-0 pb-1.5 sm:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <VegIndicator isVeg={item.isVeg ?? item.is_veg} />
                            <span className="text-[11px] font-medium text-muted-foreground truncate">
                              {item.outletName || item.outlet_name || 'AllGo Partner'}
                            </span>
                          </div>
                          {hasDiscount && (
                            <Badge
                              variant="secondary"
                              className="shrink-0 text-[10px] text-emerald-700 dark:text-emerald-300"
                            >
                              {Math.round(((basePrice - price) / basePrice) * 100)}% OFF
                            </Badge>
                          )}
                        </div>
                        <Link href={oId ? storeHref(oId, item.id) : '/'}>
                          <CardTitle className="mt-1 line-clamp-1 text-sm group-hover:text-primary">
                            {item.name}
                          </CardTitle>
                        </Link>
                        <CardDescription className="line-clamp-2 text-xs">
                          {item.description ||
                            'Prepared fresh and ready for express doorstep delivery.'}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="flex items-center justify-between gap-2 p-0 pt-2">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-sm sm:text-base font-bold">
                            ₹{price.toFixed(0)}
                          </span>
                          {hasDiscount && (
                            <span className="text-[11px] text-muted-foreground line-through">
                              ₹{basePrice.toFixed(0)}
                            </span>
                          )}
                        </div>

                        {oId &&
                          (cartMatch ? (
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
                          ) : (
                            <Button
                              size="sm"
                              className="h-8 px-3"
                              onClick={() => void handleQuickAdd(oId, item.id, item.name)}
                            >
                              + Add
                            </Button>
                          ))}
                      </CardContent>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        )}

        {/* Stores & Restaurants Section */}
        <section id="popular-stores" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight sm:text-xl">
                {urlQuery ? `Stores matching "${urlQuery}"` : 'Popular Stores & Restaurants'}
              </h2>
              <p className="text-xs text-muted-foreground">
                Tap any store to browse its complete menu, variants, and offers
              </p>
            </div>
            <Badge variant="outline" className="shrink-0 whitespace-nowrap text-xs">
              {visibleOutlets.length} stores
            </Badge>
          </div>

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Card key={n} className="pt-0 gap-0 overflow-hidden">
                  <Skeleton className="h-40 w-full rounded-none" />
                  <CardHeader className="p-4 space-y-2">
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                  </CardHeader>
                </Card>
              ))}
            </div>
          ) : visibleOutlets.length === 0 ? (
            <Empty className="border bg-background">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <HugeiconsIcon icon={Store01Icon} />
                </EmptyMedia>
                <EmptyTitle>No stores match your filters</EmptyTitle>
                <EmptyDescription>
                  Try clearing your search, disabling &quot;Open Now&quot;, or switching categories
                  above.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent className="flex-row justify-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setOpenOnly(false);
                    setVegOnly(false);
                    handleVerticalChange('ALL');
                  }}
                >
                  Show All Stores
                </Button>
                <Button variant="ghost" onClick={() => void loadStorefront(vertical, urlQuery)}>
                  Refresh
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleOutlets.slice(0, outletDisplayLimit).map((outlet) => {
                const id = outlet.outletId || outlet.id;
                const name = outlet.outletName || outlet.name || 'AllGo Store';
                const vLabel = formatVerticalLabel(outlet.verticalType || outlet.merchantType);
                const isOpen = outlet.isOpen !== false && outlet.is_open !== false;
                const isFav = favoriteIds.has(id);
                const preview = getOutletDbPreview(outlet);
                const prepMins =
                  outlet.defaultPrepTimeMinutes || outlet.estimatedDeliveryMins || 25;
                const sampleMenu = (outletItemsMap[id] || []).slice(0, 3);

                return (
                  <Card
                    key={id}
                    className="group pt-0 pb-4 gap-0 flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-md"
                  >
                    <div className="relative h-44 w-full overflow-hidden border-b bg-muted/30">
                      <Link href={storeHref(id)} className="block h-full w-full">
                        <DbMediaImage
                          src={preview.primary}
                          alt={name}
                          category={vLabel}
                          className="transition-transform duration-300 group-hover:scale-105"
                        />
                      </Link>
                      <div className="absolute left-3 top-3 flex items-center gap-1.5">
                        <Badge variant="secondary" className="shadow-xs text-[10px]">
                          {vLabel}
                        </Badge>
                        <Badge
                          variant={isOpen ? 'default' : 'secondary'}
                          className="shadow-xs text-[10px]"
                        >
                          {isOpen ? 'Open' : 'Closed'}
                        </Badge>
                      </div>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <button
                              type="button"
                              onClick={() => void handleToggleFavorite(id)}
                              aria-label={isFav ? 'Remove from favorites' : 'Save store'}
                              className={`absolute right-3 top-3 flex size-8 items-center justify-center rounded-full border bg-background/90 shadow-xs transition-colors hover:bg-background ${
                                isFav ? 'text-rose-500' : 'text-muted-foreground'
                              }`}
                            />
                          }
                        >
                          <HugeiconsIcon icon={FavouriteIcon} className="size-4" strokeWidth={2} />
                        </TooltipTrigger>
                        <TooltipContent>
                          {isFav ? 'Remove from saved stores' : 'Save store'}
                        </TooltipContent>
                      </Tooltip>

                      {preview.gallery.length > 1 && (
                        <div className="absolute bottom-2.5 right-2.5 flex gap-1">
                          {preview.gallery.slice(1).map((thumb) => (
                            <div
                              key={`${id}-thumb-${thumb}`}
                              className="size-9 overflow-hidden rounded-md border border-background/80 shadow-xs"
                            >
                              <DbMediaImage src={thumb} alt={`${name} preview`} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <CardHeader className="p-4 pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <HoverCard>
                          <HoverCardTrigger
                            render={<Link href={storeHref(id)} className="min-w-0 flex-1" />}
                          >
                            <CardTitle className="truncate text-base group-hover:text-primary transition-colors">
                              {name}
                            </CardTitle>
                          </HoverCardTrigger>
                          <HoverCardContent className="w-72 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm">{name}</span>
                              <Badge variant="outline" className="text-[10px]">
                                {vLabel}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {outlet.addressLine1 ||
                                outlet.zoneName ||
                                'Verified neighborhood outlet'}
                            </p>
                            {sampleMenu.length > 0 && (
                              <div className="space-y-1 border-t pt-2">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                  Popular on menu
                                </p>
                                {sampleMenu.map((mi: any) => (
                                  <div
                                    key={mi.id}
                                    className="flex items-center justify-between text-xs"
                                  >
                                    <span className="truncate">{mi.name}</span>
                                    <span className="font-semibold">
                                      ₹{getItemPrice(mi).toFixed(0)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </HoverCardContent>
                        </HoverCard>
                      </div>
                      <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        {(outlet.merchantHandle || outlet.handle) && (
                          <Link
                            href={`/@${outlet.merchantHandle || outlet.handle}`}
                            className="font-semibold text-primary hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            @{outlet.merchantHandle || outlet.handle}
                          </Link>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <HugeiconsIcon icon={Clock01Icon} className="size-3.5" />
                          {prepMins} mins
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <HugeiconsIcon icon={StarIcon} className="size-3.5 text-amber-500" />
                          {Number(outlet.rating || 4.4).toFixed(1)}
                        </span>
                        {(outlet.zoneName || outlet.addressLine1 || outlet.address) && (
                          <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                            <HugeiconsIcon icon={Location01Icon} className="size-3.5 shrink-0" />
                            <span className="truncate">
                              {outlet.zoneName || outlet.addressLine1 || outlet.address}
                            </span>
                          </span>
                        )}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="px-4 pt-1 pb-0 flex items-center gap-2">
                      <Button
                        nativeButton={false}
                        className="flex-1 gap-1.5"
                        size="sm"
                        render={<Link href={storeHref(id)} />}
                      >
                        <HugeiconsIcon icon={Store01Icon} className="size-4" />
                        <span>Browse Store</span>
                      </Button>
                      <SubscribeButton
                        targetType={
                          !subscribedIds.has(id) &&
                          outlet.merchantId &&
                          subscribedIds.has(outlet.merchantId)
                            ? 'MERCHANT'
                            : 'OUTLET'
                        }
                        targetId={
                          !subscribedIds.has(id) &&
                          outlet.merchantId &&
                          subscribedIds.has(outlet.merchantId)
                            ? outlet.merchantId
                            : id
                        }
                        channelName={name}
                        initialSubscribed={
                          subscribedIds.has(id) ||
                          (outlet.merchantId ? subscribedIds.has(outlet.merchantId) : false)
                        }
                        initialSubscriberCount={Number(outlet.subscriberCount || 0)}
                        size="sm"
                        showCount={false}
                      />
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Bottom Lazy Loader Sentinel & Indicator */}
          {!loading &&
            (productDisplayLimit < visibleProducts.length ||
              outletDisplayLimit < visibleOutlets.length) && (
              <div
                ref={bottomSentinelRef}
                className="flex flex-col items-center justify-center gap-2 py-6"
              >
                {loadingMore ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Spinner className="size-4 text-primary" />
                    <span>Loading more recommendations &amp; stores...</span>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    onClick={() => {
                      setProductDisplayLimit((n) => n + 8);
                      setOutletDisplayLimit((n) => n + 6);
                    }}
                  >
                    <Spinner className="size-3.5 text-muted-foreground" />
                    <span>Load More Recommendations</span>
                  </Button>
                )}
              </div>
            )}
        </section>
      </main>

      {/* Sticky Floating Cart Bar when items exist */}
      {cartItemCount > 0 && (
        <div className="sticky bottom-20 md:bottom-4 z-20 mx-auto w-full max-w-[calc(100%-1rem)] sm:max-w-lg px-1 sm:px-4">
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 rounded-2xl bg-primary px-3.5 sm:px-5 py-3 text-primary-foreground shadow-lg">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-primary-foreground/80">
                {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} in cart
              </div>
              <div className="truncate text-sm font-bold">
                ₹{cartTotal.toFixed(0)} • {cart?.outlet?.name || 'Ready to checkout'}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setCartSheetOpen(true)}
                className="rounded-lg border border-primary-foreground/30 px-2.5 sm:px-3 py-1.5 text-xs font-semibold hover:bg-primary-foreground/10"
              >
                Quick Cart
              </button>
              <Link
                href="/checkout"
                className="inline-flex items-center gap-1 rounded-lg bg-primary-foreground/15 px-2.5 sm:px-3 py-1.5 text-xs font-semibold hover:bg-primary-foreground/25"
              >
                <span>Checkout</span>
                <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      <CartSheet open={cartSheetOpen} onOpenChange={setCartSheetOpen} isAuthenticated />

      {/* Different Outlet Cart Replacement AlertDialog */}
      <AlertDialog open={Boolean(replacePrompt)} onOpenChange={(o) => !o && setReplacePrompt(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace items in cart?</AlertDialogTitle>
            <AlertDialogDescription>
              Your cart currently has items from{' '}
              <strong>{cart?.outlet?.name || 'another store'}</strong>. Would you like to clear your
              current cart and add <strong>{replacePrompt?.itemName}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setReplacePrompt(null)}>
              Keep Current Cart
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!replacePrompt) return;
                const { outletId, itemId, itemName } = replacePrompt;
                setReplacePrompt(null);
                await handleQuickAdd(outletId, itemId, itemName, true);
              }}
            >
              Replace Cart &amp; Add
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function CustomerHomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <div className="grid gap-4 lg:grid-cols-3">
            <Skeleton className="h-64 rounded-2xl lg:col-span-2" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        </div>
      }
    >
      <CustomerStorefrontContent />
    </Suspense>
  );
}
