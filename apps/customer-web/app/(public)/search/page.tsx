'use client';

import { CartSheet } from '@/components/CartSheet';
import { DbMediaImage } from '@/components/DbMediaImage';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Skeleton,
  Spinner,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@allgo/ui';
import {
  Add01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  Clock01Icon,
  FavouriteIcon,
  FilterIcon,
  Location01Icon,
  Remove01Icon,
  Search01Icon,
  StarIcon,
  Store01Icon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type React from 'react';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

const VERTICAL_OPTIONS = [
  { value: 'ALL', label: 'All Verticals' },
  { value: 'FOOD', label: 'Restaurants & Food' },
  { value: 'GROCERY', label: 'Quick Mart' },
  { value: 'HOME_MADE', label: 'Home Kitchens' },
] as const;

const PRICE_RANGES = [
  { value: 'ALL', label: 'Any Price', min: undefined, max: undefined },
  { value: 'UNDER_199', label: 'Under ₹199', min: undefined, max: 199 },
  { value: '200_499', label: '₹200 – ₹499', min: 200, max: 499 },
  { value: 'OVER_500', label: '₹500 & Above', min: 500, max: undefined },
] as const;

const VERTICAL_SHORT_LABELS: Record<string, string> = {
  ALL: 'All',
  FOOD: 'Food',
  GROCERY: 'Mart',
  HOME_MADE: 'Home',
};

const BROWSE_CACHE_TTL_MS = 60_000;

const SORT_LABELS: Record<string, string> = {
  relevance: 'Best Match',
  price_low_high: 'Price: Low → High',
  price_high_low: 'Price: High → Low',
  fastest: 'Fastest Delivery',
};

function CustomerSearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const urlVertical = searchParams.get('vertical') || 'ALL';

  const [queryInput, setQueryInput] = useState(urlQuery);
  const [vertical, setVertical] = useState(urlVertical);
  const [vegOnly, setVegOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [priceBand, setPriceBand] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<string>('relevance');
  const [activeTab, setActiveTab] = useState<'ALL' | 'ITEMS' | 'STORES'>('ALL');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [items, setItems] = useState<any[]>([]);
  const [outlets, setOutlets] = useState<any[]>([]);
  const [outletPreviewMap, setOutletPreviewMap] = useState<Record<string, string | null>>({});
  const [dbCategories, setDbCategories] = useState<any[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [cart, setCart] = useState<any>(null);
  const [cartSheetOpen, setCartSheetOpen] = useState(false);

  const [itemLimit, setItemLimit] = useState(12);
  const [outletLimit, setOutletLimit] = useState(9);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const searchReqIdRef = useRef(0);
  const browseCacheRef = useRef<
    Map<
      string,
      {
        fetchedAt: number;
        items: any[];
        outlets: any[];
        previewMap: Record<string, string | null>;
      }
    >
  >(new Map());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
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
    setQueryInput(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    setVertical(urlVertical);
  }, [urlVertical]);

  useEffect(() => {
    customerApi
      .getMe()
      .then(async (me) => {
        if (!me?.id) return;
        const [cartData, favs] = await Promise.all([
          customerApi.getCart().catch(() => null),
          customerApi.getFavorites().catch(() => []),
        ]);
        setCart(cartData);
        setFavoriteIds(
          new Set(
            (Array.isArray(favs) ? favs : []).map((f: any) => f.id || f.outletId || f.outlet_id),
          ),
        );
      })
      .catch(() => {});

    const onCart = () => {
      customerApi
        .getCart()
        .then((c) => setCart(c))
        .catch(() => {});
    };
    const onAddressChanged = () => {
      browseCacheRef.current.clear();
    };
    window.addEventListener('allgo:cart-updated', onCart);
    window.addEventListener('allgo:address-updated', onAddressChanged);
    return () => {
      window.removeEventListener('allgo:cart-updated', onCart);
      window.removeEventListener('allgo:address-updated', onAddressChanged);
    };
  }, []);

  useEffect(() => {
    const targetVerticals = vertical === 'ALL' ? ['FOOD', 'GROCERY', 'HOME_MADE'] : [vertical];
    Promise.all(targetVerticals.map((v) => customerApi.getDiscoveryCategories(v).catch(() => [])))
      .then((groups) => {
        const seen = new Map<string, any>();
        for (const list of groups) {
          for (const cat of Array.isArray(list) ? list : []) {
            if (cat?.name && !seen.has(cat.name)) seen.set(cat.name, cat);
          }
        }
        setDbCategories(Array.from(seen.values()).slice(0, 12));
      })
      .catch(() => {});
  }, [vertical]);

  const serverSortBy =
    sortBy === 'price_low_high' || sortBy === 'price_high_low' ? sortBy : undefined;

  const runSearch = useCallback(async () => {
    const reqId = ++searchReqIdRef.current;
    const trimmedQuery = urlQuery.trim();
    const activeBand = PRICE_RANGES.find((b) => b.value === priceBand) || PRICE_RANGES[0];

    // Fast path: reuse per-vertical browse catalog cache within TTL
    if (!trimmedQuery) {
      const cached = browseCacheRef.current.get(vertical);
      if (cached && Date.now() - cached.fetchedAt < BROWSE_CACHE_TTL_MS) {
        setItems(cached.items);
        setOutlets(cached.outlets);
        setOutletPreviewMap(cached.previewMap);
        setItemLimit(12);
        setOutletLimit(9);
        setError(null);
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    setError(null);
    setItemLimit(12);
    setOutletLimit(9);

    try {
      if (trimmedQuery) {
        const res = await customerApi.searchDiscovery(trimmedQuery, vertical, {
          isVeg: vegOnly || undefined,
          minPrice: activeBand.min,
          maxPrice: activeBand.max,
          sortBy: serverSortBy,
          limit: 40,
        });
        if (searchReqIdRef.current !== reqId) return;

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

        const normalizedOutlets = rawOutlets.map(normalizeOutlet);
        const foundOutlets =
          vertical === 'ALL'
            ? normalizedOutlets
            : normalizedOutlets.filter((o: any) => o.verticalType === vertical);
        const foundItems = rawItems.map((it: any) => ({
          ...it,
          outletId: it.outletId || it.outlet_id,
          outletName: it.outletName || it.outlet_name || 'AllGo Partner',
          verticalType: it.verticalType || it.vertical_type || 'FOOD',
        }));

        const previewMap: Record<string, string | null> = {};
        const byOutlet: Record<string, any[]> = {};
        for (const it of foundItems) {
          if (!it.outletId) continue;
          if (!byOutlet[it.outletId]) byOutlet[it.outletId] = [];
          byOutlet[it.outletId]!.push(it);
          const img = getItemImage(it);
          if (img && !previewMap[it.outletId]) previewMap[it.outletId] = img;
        }

        const knownIds = new Set(foundOutlets.map((o: any) => getOutletId(o)));
        const missingIds = Object.keys(byOutlet).filter((id) => id && !knownIds.has(id));
        let mergedOutlets = foundOutlets;
        if (missingIds.length > 0) {
          const extras = await Promise.all(
            missingIds.slice(0, 12).map(async (id) => {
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
          if (searchReqIdRef.current !== reqId) return;
          mergedOutlets = [...foundOutlets, ...extras];
        }

        setItems(foundItems);
        setOutlets(mergedOutlets);
        setOutletPreviewMap(previewMap);
      } else {
        // Browse catalog mode when visiting /search with empty query
        const outletList = (await customerApi.listOutlets(vertical)).map(normalizeOutlet);
        if (searchReqIdRef.current !== reqId) return;
        setOutlets(outletList);

        const batches = await Promise.all(
          outletList.slice(0, 16).map(async (o) => {
            const oId = getOutletId(o);
            const oName = getOutletName(o);
            const vType = o.verticalType || inferVerticalFromMerchantType(o.merchantType);
            try {
              const prodRes = await customerApi.getOutletProducts(oId);
              const list = Array.isArray(prodRes?.items)
                ? prodRes.items
                : Array.isArray(prodRes)
                  ? prodRes
                  : [];
              return {
                oId,
                items: list.map((it: any) => ({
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
        if (searchReqIdRef.current !== reqId) return;

        const mergedItems: any[] = [];
        const previewMap: Record<string, string | null> = {};
        for (const b of batches) {
          mergedItems.push(...b.items);
          for (const it of b.items) {
            const img = getItemImage(it);
            if (img && !previewMap[b.oId]) {
              previewMap[b.oId] = img;
              break;
            }
          }
        }
        browseCacheRef.current.set(vertical, {
          fetchedAt: Date.now(),
          items: mergedItems,
          outlets: outletList,
          previewMap,
        });
        setItems(mergedItems);
        setOutletPreviewMap(previewMap);
      }
    } catch (err: any) {
      if (searchReqIdRef.current !== reqId) return;
      setError(err?.message || 'Unable to load search results right now.');
      setItems([]);
      setOutlets([]);
    } finally {
      if (searchReqIdRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [urlQuery, vertical, vegOnly, priceBand, serverSortBy]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  const activeBand = PRICE_RANGES.find((b) => b.value === priceBand) || PRICE_RANGES[0];

  const closedOutletIds = useMemo(() => {
    const set = new Set<string>();
    for (const o of outlets) {
      if (!isOutletOpen(o)) set.add(getOutletId(o));
    }
    return set;
  }, [outlets]);

  const visibleItems = useMemo(() => {
    const filtered = items.filter((it) => {
      if (vegOnly && (it.isVeg === false || it.is_veg === false)) return false;
      if (openOnly) {
        const oId = String(it.outletId || it.outlet_id || '');
        if (
          (oId && closedOutletIds.has(oId)) ||
          it.outletIsOpen === false ||
          it.is_open === false
        ) {
          return false;
        }
      }
      const p = getItemPrice(it);
      if (activeBand.min !== undefined && p < activeBand.min) return false;
      if (activeBand.max !== undefined && p > activeBand.max) return false;
      return true;
    });
    if (sortBy === 'price_low_high') {
      return [...filtered].sort((a, b) => getItemPrice(a) - getItemPrice(b));
    }
    if (sortBy === 'price_high_low') {
      return [...filtered].sort((a, b) => getItemPrice(b) - getItemPrice(a));
    }
    return filtered;
  }, [items, vegOnly, openOnly, closedOutletIds, activeBand, sortBy]);

  const visibleOutlets = useMemo(() => {
    const filtered = outlets.filter((o) => {
      if (openOnly && !isOutletOpen(o)) return false;
      return true;
    });
    if (sortBy === 'fastest') {
      return [...filtered].sort(
        (a, b) =>
          Number(a.defaultPrepTimeMinutes || a.estimatedDeliveryMins || 25) -
          Number(b.defaultPrepTimeMinutes || b.estimatedDeliveryMins || 25),
      );
    }
    return filtered;
  }, [outlets, openOnly, sortBy]);

  const showItems = activeTab === 'ALL' || activeTab === 'ITEMS';
  const showStores = activeTab === 'ALL' || activeTab === 'STORES';
  const hasMore =
    (showItems && itemLimit < visibleItems.length) ||
    (showStores && outletLimit < visibleOutlets.length);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || loading || !hasMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setLoadingMore(true);
          setTimeout(() => {
            setItemLimit((n) => n + 12);
            setOutletLimit((n) => n + 6);
            setLoadingMore(false);
          }, 260);
        }
      },
      { rootMargin: '160px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [loading, hasMore]);

  const cartItemByItemId = useMemo(() => {
    const map = new Map<string, any>();
    if (Array.isArray(cart?.items)) {
      for (const ci of cart.items) map.set(ci.itemId, ci);
    }
    return map;
  }, [cart]);

  const pushSearchUrl = (nextQ: string, nextVertical: string) => {
    const params = new URLSearchParams();
    if (nextQ.trim()) params.set('q', nextQ.trim());
    if (nextVertical && nextVertical !== 'ALL') params.set('vertical', nextVertical);
    const qs = params.toString();
    router.push(qs ? `/search?${qs}` : '/search');
  };

  const handleQuickAdd = async (
    outletId: string,
    itemId: string,
    itemName: string,
    replaceCart = false,
  ) => {
    setNotice(null);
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
        description: `"${itemName}" added to your cart.`,
        type: 'success',
        timeout: 3000,
      });
    } catch (err: any) {
      if (isUnauthenticatedError(err)) {
        redirectToLoginForProduct(router, outletId, itemId, itemName);
        return;
      }
      const msg = err?.message || 'Please sign in to add items to your cart.';
      const needsCustom = /variant|option|custom|required/i.test(msg);
      if (needsCustom) {
        setNotice({
          text: `"${itemName}" requires choosing a size or add-on before adding to cart.`,
          isError: true,
          customizeHref: storeHref(outletId, itemId),
        });
      } else {
        setNotice({ text: msg, isError: true });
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
      toast.add({
        title: 'Cart update failed',
        description: err?.message || 'Unable to update quantity.',
        type: 'error',
        timeout: 3500,
      });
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

  const resetAllFilters = () => {
    setVegOnly(false);
    setOpenOnly(false);
    setPriceBand('ALL');
    setSortBy('relevance');
    setVertical('ALL');
    router.push(urlQuery ? `/search?q=${encodeURIComponent(urlQuery)}` : '/search');
  };

  const filterSidebarContent = (
    <div className="space-y-5 text-sm">
      <div className="space-y-2.5">
        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Vertical
        </Label>
        <RadioGroup
          value={vertical}
          onValueChange={(val) => {
            const v = String(val || 'ALL');
            setVertical(v);
            pushSearchUrl(urlQuery, v);
          }}
          className="gap-2"
        >
          {VERTICAL_OPTIONS.map((opt) => (
            <label key={opt.value} className="flex items-center gap-2.5 text-xs cursor-pointer">
              <RadioGroupItem value={opt.value} />
              <span>{opt.label}</span>
            </label>
          ))}
        </RadioGroup>
      </div>

      <Separator />

      <div className="space-y-3">
        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Preferences
        </Label>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium">
            <VegIndicator isVeg />
            <span>Pure Veg Only</span>
          </div>
          <Switch checked={vegOnly} onCheckedChange={setVegOnly} />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium">Open Now</span>
          <Switch checked={openOnly} onCheckedChange={setOpenOnly} />
        </div>
      </div>

      <Separator />

      <div className="space-y-2.5">
        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Price Range
        </Label>
        <RadioGroup
          value={priceBand}
          onValueChange={(val) => setPriceBand(String(val || 'ALL'))}
          className="gap-2"
        >
          {PRICE_RANGES.map((band) => (
            <label key={band.value} className="flex items-center gap-2.5 text-xs cursor-pointer">
              <RadioGroupItem value={band.value} />
              <span>{band.label}</span>
            </label>
          ))}
        </RadioGroup>
      </div>

      {dbCategories.length > 0 && (
        <>
          <Separator />
          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Browse Categories
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {dbCategories.map((cat: any) => {
                const active = urlQuery.toLowerCase() === String(cat.name || '').toLowerCase();
                return (
                  <button
                    key={cat.id || cat.name}
                    type="button"
                    onClick={() => {
                      setMobileFilterOpen(false);
                      pushSearchUrl(cat.name, vertical);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                      active
                        ? 'border-primary bg-primary/10 text-primary font-semibold'
                        : 'border-border bg-muted/40 hover:bg-muted'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      <Button variant="outline" size="sm" className="w-full" onClick={resetAllFilters}>
        Reset All Filters
      </Button>
    </div>
  );

  const activeFilterCount =
    (vertical !== 'ALL' ? 1 : 0) +
    (vegOnly ? 1 : 0) +
    (openOnly ? 1 : 0) +
    (priceBand !== 'ALL' ? 1 : 0);

  return (
    <div className="bg-muted/25">
      <main className="mx-auto max-w-7xl space-y-4 sm:space-y-5 px-3 py-4 sm:px-6 sm:py-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/" />}>Storefront</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="truncate max-w-[200px] sm:max-w-none">
                {urlQuery ? `Search: ${urlQuery}` : 'Search & Explore'}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        {/* Styled Search Bar & Quick Mobile Filters Card */}
        <Card className="p-3 sm:p-4 gap-3 rounded-2xl border-border/80 shadow-xs">
          <form
            onSubmit={(e: React.FormEvent) => {
              e.preventDefault();
              pushSearchUrl(queryInput, vertical);
            }}
            className="flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-1.5 rounded-4xl border border-input bg-input/30 p-1 outline-none transition-[color,background-color,border-color,box-shadow] duration-200 ease-out hover:border-ring/50 focus-within:border-ring focus-within:bg-background focus-within:ring-[3px] focus-within:ring-ring/50">
              <Select
                value={vertical}
                items={VERTICAL_SHORT_LABELS}
                onValueChange={(v) => {
                  const next = String(v || 'ALL');
                  setVertical(next);
                  pushSearchUrl(queryInput, next);
                }}
              >
                <SelectTrigger className="h-9 w-[86px] sm:w-32 shrink-0 rounded-4xl border-0 bg-background/85 px-2.5 text-xs font-medium shadow-none transition-colors hover:bg-muted focus-visible:border-transparent focus-visible:ring-0">
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  {VERTICAL_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="relative flex-1 min-w-0">
                <HugeiconsIcon
                  icon={Search01Icon}
                  className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground hidden sm:block"
                />
                <Input
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="Search biryani, filter coffee, milk, stores..."
                  className="h-9 border-0 bg-transparent px-2 sm:pl-9 pr-8 text-sm shadow-none focus-visible:ring-0"
                />
                {queryInput && (
                  <button
                    type="button"
                    aria-label="Clear query"
                    onClick={() => {
                      setQueryInput('');
                      pushSearchUrl('', vertical);
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
                  </button>
                )}
              </div>

              <Button
                type="submit"
                size="sm"
                className="h-9 gap-1.5 px-3 sm:px-4 shrink-0 rounded-xl"
              >
                <HugeiconsIcon icon={Search01Icon} className="size-4" />
                <span className="hidden sm:inline">Search Catalog</span>
                <span className="sm:hidden">Search</span>
              </Button>
            </div>

            {/* Mobile Filters Trigger */}
            <Sheet open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
              <SheetTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 gap-1.5 rounded-xl lg:hidden justify-center"
                  >
                    <HugeiconsIcon icon={FilterIcon} className="size-4" />
                    <span>Filters</span>
                    {activeFilterCount > 0 && (
                      <Badge variant="default" className="ml-0.5 px-1.5 py-0 text-[10px]">
                        {activeFilterCount}
                      </Badge>
                    )}
                  </Button>
                }
              />
              <SheetContent side="left" className="w-[86vw] max-w-80 overflow-y-auto p-5">
                <SheetHeader className="p-0">
                  <SheetTitle>Filter Results</SheetTitle>
                  <SheetDescription>Refine dishes, groceries, and stores.</SheetDescription>
                </SheetHeader>
                <div className="mt-4">{filterSidebarContent}</div>
              </SheetContent>
            </Sheet>
          </form>

          {/* Horizontal Quick-Filter & Category Chips Rail */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                vegOnly
                  ? 'border-emerald-600 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                  : 'border-border bg-background hover:bg-muted'
              }`}
            >
              <VegIndicator isVeg />
              <span>Pure Veg</span>
            </button>
            <button
              type="button"
              onClick={() => setOpenOnly((v) => !v)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                openOnly
                  ? 'border-primary bg-primary/10 text-primary font-semibold'
                  : 'border-border bg-background hover:bg-muted'
              }`}
            >
              <span>Open Now</span>
            </button>
            <button
              type="button"
              onClick={() => setPriceBand((b) => (b === 'UNDER_199' ? 'ALL' : 'UNDER_199'))}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                priceBand === 'UNDER_199'
                  ? 'border-primary bg-primary/10 text-primary font-semibold'
                  : 'border-border bg-background hover:bg-muted'
              }`}
            >
              <span>Under ₹199</span>
            </button>
            {dbCategories.slice(0, 8).map((cat: any) => {
              const active = urlQuery.toLowerCase() === String(cat.name || '').toLowerCase();
              return (
                <button
                  key={`chip-${cat.id || cat.name}`}
                  type="button"
                  onClick={() => pushSearchUrl(active ? '' : cat.name, vertical)}
                  className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs transition-colors whitespace-nowrap ${
                    active
                      ? 'border-primary bg-primary text-primary-foreground font-semibold'
                      : 'border-border bg-muted/40 hover:bg-muted'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </Card>

        {notice && (
          <Alert variant={notice.isError ? 'destructive' : 'default'}>
            <AlertTitle>{notice.isError ? 'Notice' : 'Cart updated'}</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-2">
              <span>{notice.text}</span>
              {notice.customizeHref && (
                <Button
                  nativeButton={false}
                  size="xs"
                  variant="outline"
                  render={<Link href={notice.customizeHref} />}
                >
                  Choose Options
                </Button>
              )}
            </AlertDescription>
            <AlertAction>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Dismiss"
                onClick={() => setNotice(null)}
              >
                <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
              </Button>
            </AlertAction>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Search unavailable</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="grid gap-6 lg:grid-cols-[260px_1fr] lg:items-start">
          {/* Desktop Left Sidebar Filters */}
          <aside className="hidden lg:block sticky top-28">
            <Card className="p-4 gap-0">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-sm font-bold">
                  <HugeiconsIcon icon={FilterIcon} className="size-4 text-primary" />
                  <span>Filters</span>
                </h2>
                {(vegOnly || openOnly || priceBand !== 'ALL' || vertical !== 'ALL') && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
              {filterSidebarContent}
            </Card>
          </aside>

          {/* Main Results Column */}
          <div className="space-y-4 sm:space-y-5 min-w-0">
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-background px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold sm:text-lg">
                  {urlQuery ? `Results for "${urlQuery}"` : 'Explore All Dishes & Stores'}
                </h1>
                <p className="text-xs text-muted-foreground">
                  {loading
                    ? 'Searching neighborhood menus...'
                    : `${visibleItems.length} item${visibleItems.length === 1 ? '' : 's'} • ${visibleOutlets.length} store${visibleOutlets.length === 1 ? '' : 's'}`}
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Tabs
                  value={activeTab}
                  onValueChange={(v) => setActiveTab((v as 'ALL' | 'ITEMS' | 'STORES') || 'ALL')}
                  className="w-full sm:w-auto"
                >
                  <TabsList className="grid h-8 w-full grid-cols-3 sm:inline-flex sm:w-auto">
                    <TabsTrigger
                      value="ALL"
                      className="whitespace-nowrap text-[11px] sm:text-xs px-1.5 sm:px-2.5"
                    >
                      All
                    </TabsTrigger>
                    <TabsTrigger
                      value="ITEMS"
                      className="whitespace-nowrap text-[11px] sm:text-xs px-1.5 sm:px-2.5"
                    >
                      Items ({visibleItems.length})
                    </TabsTrigger>
                    <TabsTrigger
                      value="STORES"
                      className="whitespace-nowrap text-[11px] sm:text-xs px-1.5 sm:px-2.5"
                    >
                      Stores ({visibleOutlets.length})
                    </TabsTrigger>
                  </TabsList>
                </Tabs>

                <Select
                  value={sortBy}
                  items={SORT_LABELS}
                  onValueChange={(val) => setSortBy(val || 'relevance')}
                >
                  <SelectTrigger className="h-8 w-full sm:w-[175px] text-xs">
                    <SelectValue placeholder="Sort results" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SORT_LABELS).map(([k, lbl]) => (
                      <SelectItem key={k} value={k}>
                        {lbl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {activeFilterCount > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {vertical !== 'ALL' && (
                  <Button
                    size="xs"
                    variant="secondary"
                    className="gap-1 rounded-full"
                    onClick={() => {
                      setVertical('ALL');
                      pushSearchUrl(urlQuery, 'ALL');
                    }}
                  >
                    <span>{formatVerticalLabel(vertical)}</span>
                    <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
                  </Button>
                )}
                {vegOnly && (
                  <Button
                    size="xs"
                    variant="secondary"
                    className="gap-1 rounded-full"
                    onClick={() => setVegOnly(false)}
                  >
                    <span>Pure Veg</span>
                    <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
                  </Button>
                )}
                {openOnly && (
                  <Button
                    size="xs"
                    variant="secondary"
                    className="gap-1 rounded-full"
                    onClick={() => setOpenOnly(false)}
                  >
                    <span>Open Now</span>
                    <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
                  </Button>
                )}
                {priceBand !== 'ALL' && (
                  <Button
                    size="xs"
                    variant="secondary"
                    className="gap-1 rounded-full"
                    onClick={() => setPriceBand('ALL')}
                  >
                    <span>{PRICE_RANGES.find((b) => b.value === priceBand)?.label}</span>
                    <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
                  </Button>
                )}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-2 py-1 text-xs font-medium text-primary hover:underline"
                >
                  Reset all
                </button>
              </div>
            )}

            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Card key={n} className="pt-0 pb-4 gap-0 overflow-hidden">
                    <Skeleton className="h-40 w-full rounded-none" />
                    <CardHeader className="p-4 pb-2 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </CardHeader>
                    <CardContent className="flex justify-between px-4 pt-1 pb-0">
                      <Skeleton className="h-5 w-12" />
                      <Skeleton className="h-8 w-16 rounded-lg" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : visibleItems.length === 0 && visibleOutlets.length === 0 ? (
              <Empty className="border bg-background py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <HugeiconsIcon icon={Search01Icon} />
                  </EmptyMedia>
                  <EmptyTitle>No matches found</EmptyTitle>
                  <EmptyDescription>
                    Try a different keyword or reset your filters to browse all neighborhood stores.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" onClick={resetAllFilters}>
                    Reset Search &amp; Filters
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <>
                {showItems && visibleItems.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-base font-bold tracking-tight">
                      Dishes &amp; Products ({visibleItems.length})
                    </h2>
                    <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {visibleItems.slice(0, itemLimit).map((item) => {
                        const price = getItemPrice(item);
                        const basePrice = Number(item.basePriceInr ?? item.base_price_inr ?? price);
                        const hasDiscount = basePrice > price && price > 0;
                        const inStock =
                          item.isInStock !== false &&
                          item.outletIsAvailable !== false &&
                          item.outlet_available !== false;
                        const oId = item.outletId || item.outlet_id;
                        const cartMatch = cartItemByItemId.get(item.id);
                        return (
                          <Card
                            key={`${oId}-${item.id}`}
                            className="group py-0 gap-0 flex flex-row sm:flex-col justify-between overflow-hidden transition-shadow hover:shadow-md"
                          >
                            <Link
                              href={oId ? storeHref(oId, item.id) : '/'}
                              className="relative block w-28 min-h-28 shrink-0 sm:w-full sm:h-40 overflow-hidden border-r sm:border-r-0 sm:border-b bg-muted/30"
                            >
                              <DbMediaImage
                                src={getItemImage(item)}
                                alt={item.name || 'Product'}
                                category={
                                  item.categoryName ||
                                  item.category_name ||
                                  formatVerticalLabel(item.verticalType)
                                }
                                className="transition-transform duration-300 group-hover:scale-105"
                              />
                              {!inStock && (
                                <div className="absolute inset-0 flex items-center justify-center bg-background/70">
                                  <Badge variant="secondary" className="text-[10px]">
                                    Out of Stock
                                  </Badge>
                                </div>
                              )}
                            </Link>
                            <div className="flex flex-1 min-w-0 flex-col justify-between p-3 sm:p-4 sm:gap-2">
                              <CardHeader className="p-0 pb-1.5 sm:pb-0">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <VegIndicator isVeg={item.isVeg ?? item.is_veg} />
                                    <span className="truncate text-[11px] font-medium text-muted-foreground">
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
                                      disabled={!inStock}
                                      onClick={() => void handleQuickAdd(oId, item.id, item.name)}
                                    >
                                      {inStock ? '+ Add' : 'Unavailable'}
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

                {showStores && visibleOutlets.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-base font-bold tracking-tight">
                      Stores &amp; Restaurants ({visibleOutlets.length})
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {visibleOutlets.slice(0, outletLimit).map((outlet) => {
                        const id = getOutletId(outlet);
                        const name = getOutletName(outlet);
                        const vLabel = formatVerticalLabel(
                          outlet.verticalType || outlet.merchantType,
                        );
                        const isOpen = isOutletOpen(outlet);
                        const isFav = favoriteIds.has(id);
                        const prepMins =
                          outlet.defaultPrepTimeMinutes || outlet.estimatedDeliveryMins || 25;
                        return (
                          <Card
                            key={id}
                            className="group pt-0 pb-4 gap-0 flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-md"
                          >
                            <div className="relative h-40 w-full overflow-hidden border-b bg-muted/30">
                              <Link href={storeHref(id)} className="block h-full w-full">
                                <DbMediaImage
                                  src={
                                    outlet.bannerUrl ||
                                    outlet.imageUrl ||
                                    outletPreviewMap[id] ||
                                    null
                                  }
                                  alt={name}
                                  category={vLabel}
                                  className="transition-transform duration-300 group-hover:scale-105"
                                />
                              </Link>
                              <div className="absolute left-3 top-3 flex items-center gap-1.5">
                                <Badge variant="secondary" className="text-[10px]">
                                  {vLabel}
                                </Badge>
                                <Badge
                                  variant={isOpen ? 'default' : 'secondary'}
                                  className="text-[10px]"
                                >
                                  {isOpen ? 'Open' : 'Closed'}
                                </Badge>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleToggleFavorite(id)}
                                aria-label={isFav ? 'Remove favorite' : 'Save store'}
                                className={`absolute right-3 top-3 flex size-8 items-center justify-center rounded-full border bg-background/90 shadow-xs ${
                                  isFav ? 'text-rose-500' : 'text-muted-foreground'
                                }`}
                              >
                                <HugeiconsIcon icon={FavouriteIcon} className="size-4" />
                              </button>
                            </div>
                            <CardHeader className="p-4 pb-2">
                              <Link href={storeHref(id)}>
                                <CardTitle className="truncate text-base group-hover:text-primary">
                                  {name}
                                </CardTitle>
                              </Link>
                              <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                  <HugeiconsIcon icon={Clock01Icon} className="size-3.5" />
                                  {prepMins} mins
                                </span>
                                <span className="inline-flex items-center gap-1 font-medium text-foreground whitespace-nowrap">
                                  <HugeiconsIcon
                                    icon={StarIcon}
                                    className="size-3.5 text-amber-500"
                                  />
                                  {Number(outlet.rating || 4.4).toFixed(1)}
                                </span>
                                {(outlet.zoneName || outlet.addressLine1) && (
                                  <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                                    <HugeiconsIcon
                                      icon={Location01Icon}
                                      className="size-3.5 shrink-0"
                                    />
                                    <span className="truncate">
                                      {outlet.zoneName || outlet.addressLine1}
                                    </span>
                                  </span>
                                )}
                              </CardDescription>
                            </CardHeader>
                            <CardContent className="px-4 pt-1 pb-0">
                              <Button
                                nativeButton={false}
                                className="w-full gap-1.5"
                                size="sm"
                                render={<Link href={storeHref(id)} />}
                              >
                                <HugeiconsIcon icon={Store01Icon} className="size-4" />
                                <span>Browse Store &amp; Menu</span>
                              </Button>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Bottom Lazy Loading Sentinel & Loader Icon */}
                {hasMore && (
                  <div
                    ref={sentinelRef}
                    className="flex flex-col items-center justify-center gap-2 py-6"
                  >
                    {loadingMore ? (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Spinner className="size-4 text-primary" />
                        <span>Loading more search results...</span>
                      </div>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() => {
                          setItemLimit((n) => n + 12);
                          setOutletLimit((n) => n + 6);
                        }}
                      >
                        <Spinner className="size-3.5 text-muted-foreground" />
                        <span>Load More Results</span>
                      </Button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {Array.isArray(cart?.items) && cart.items.length > 0 && (
        <div className="sticky bottom-20 md:bottom-4 z-20 mx-auto w-full max-w-[calc(100%-1rem)] sm:max-w-lg px-1 sm:px-4">
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 rounded-2xl bg-primary px-3.5 sm:px-5 py-3 text-primary-foreground shadow-lg">
            <div className="min-w-0 flex-1 truncate text-sm font-bold">
              {cart.items.reduce((s: number, i: any) => s + Number(i.quantity || 1), 0)} items • ₹
              {Number(
                cart?.pricing?.finalPayableAmountInr ?? cart?.pricing?.itemsSubtotalInr ?? 0,
              ).toFixed(0)}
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

      <AlertDialog open={Boolean(replacePrompt)} onOpenChange={(o) => !o && setReplacePrompt(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace items in cart?</AlertDialogTitle>
            <AlertDialogDescription>
              Your cart currently holds items from{' '}
              <strong>{cart?.outlet?.name || 'another store'}</strong>. Clear it and add{' '}
              <strong>{replacePrompt?.itemName}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setReplacePrompt(null)}>Keep Cart</AlertDialogCancel>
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

export default function CustomerSearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
          <Skeleton className="h-14 w-full rounded-xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Card key={n} className="pt-0 pb-4 gap-0 overflow-hidden">
                <Skeleton className="h-40 w-full rounded-none" />
                <CardHeader className="p-4 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      }
    >
      <CustomerSearchContent />
    </Suspense>
  );
}
