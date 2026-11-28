'use client';

import { CartSheet } from '@/components/CartSheet';
import { useCustomerSession } from '@/components/CustomerSessionContext';
import { customerApi } from '@/lib/api';
import { storeHref } from '@/lib/store-ref';
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  HugeiconsIcon,
  Input,
  RadioGroup,
  RadioGroupItem,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast,
} from '@allgo/ui';
import {
  ArrowRight01Icon,
  Cancel01Icon,
  Car01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Home01Icon,
  Location01Icon,
  Motorbike01Icon,
  PackageIcon,
  Restaurant01Icon,
  Search01Icon,
  ShoppingBag01Icon,
  ShoppingCart01Icon,
  Store01Icon,
  UserIcon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type React from 'react';
import { Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

const SEARCH_VERTICALS: Record<string, string> = {
  ALL: 'All',
  FOOD: 'Food',
  GROCERY: 'Quick Mart',
  HOME_MADE: 'Home Kitchen',
};

const RIDE_MODE_LINKS = [
  { key: 'BIKE', label: 'Bike Taxi', icon: Motorbike01Icon, eta: '~3 mins' },
  { key: 'AUTO', label: 'AllGo Auto', icon: Car01Icon, eta: '~4 mins' },
  { key: 'CAB_ECONOMY', label: 'Mini Cab', icon: Car01Icon, eta: '~5 mins' },
  { key: 'CAB_PREMIUM', label: 'Prime Sedan', icon: Car01Icon, eta: '~6 mins' },
];

const RECENT_KEY = 'allgo_customer_recent_searches';
const MAX_RECENT = 6;

function loadRecent(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(parsed)
      ? parsed.filter((s) => typeof s === 'string').slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

function persistRecent(list: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {}
}

type SearchOption = {
  id: string;
  kind: 'recent' | 'popular' | 'outlet' | 'item' | 'category' | 'query';
  label: string;
  price?: string;
  onSelect: () => void;
};

type SearchSection = {
  title: string;
  options: SearchOption[];
  layout?: 'list' | 'chips';
};

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="bg-transparent font-semibold text-foreground">
        {text.slice(i, i + q.length)}
      </mark>
      {text.slice(i + q.length)}
    </>
  );
}

function SuggestionSectionTitle({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-2.5 pb-1 pt-2">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {children}
      </span>
      {action}
    </div>
  );
}

export function HeaderSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [text, setText] = useState(searchParams.get('q') || '');
  const [vertical, setVertical] = useState(searchParams.get('vertical') || 'ALL');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [suggest, setSuggest] = useState<{
    items: any[];
    outlets: any[];
    categories: any[];
  } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [popular, setPopular] = useState<any[]>([]);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reqId = useRef(0);
  const listId = useId();

  const q = text.trim();
  const isTyping = q.length >= 2;

  useEffect(() => {
    setText(searchParams.get('q') || '');
    setVertical(searchParams.get('vertical') || 'ALL');
  }, [searchParams]);

  useEffect(() => {
    if (pathname !== undefined) {
      setOpen(false);
    }
  }, [pathname]);

  useEffect(() => {
    setRecent(loadRecent());
    Promise.all([
      customerApi.getDiscoveryCategories('FOOD').catch(() => []),
      customerApi.getDiscoveryCategories('GROCERY').catch(() => []),
    ]).then(([food, grocery]) => {
      const map = new Map<string, any>();
      for (const c of [
        ...(Array.isArray(food) ? food : []),
        ...(Array.isArray(grocery) ? grocery : []),
      ]) {
        if (c?.name && !map.has(c.name)) map.set(c.name, c);
      }
      setPopular(Array.from(map.values()).slice(0, 8));
    });
  }, []);

  useEffect(() => {
    if (!isTyping) {
      setSuggest(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const id = ++reqId.current;
    const timer = setTimeout(() => {
      customerApi
        .getSearchSuggestions(q, vertical)
        .then((res) => {
          if (id !== reqId.current) return;
          const raw = Array.isArray(res?.suggestions) ? res.suggestions : [];
          setSuggest({
            items: Array.isArray(res?.items)
              ? res.items
              : raw.filter((s: any) => s.type === 'ITEM'),
            outlets: Array.isArray(res?.outlets)
              ? res.outlets
              : raw.filter((s: any) => s.type === 'OUTLET'),
            categories: Array.isArray(res?.categories)
              ? res.categories
              : raw.filter((s: any) => s.type === 'CATEGORY'),
          });
        })
        .catch(() => {
          if (id === reqId.current) setSuggest(null);
        })
        .finally(() => {
          if (id === reqId.current) setLoading(false);
        });
    }, 200);
    return () => clearTimeout(timer);
  }, [q, isTyping, vertical]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const runSearch = useCallback(
    (query: string) => {
      const cleaned = query.trim();
      setOpen(false);
      if (cleaned) {
        const next = [
          cleaned,
          ...loadRecent().filter((s) => s.toLowerCase() !== cleaned.toLowerCase()),
        ].slice(0, MAX_RECENT);
        persistRecent(next);
        setRecent(next);
      }
      const params = new URLSearchParams();
      if (cleaned) params.set('q', cleaned);
      if (vertical !== 'ALL') params.set('vertical', vertical);
      const qs = params.toString();
      router.push(qs ? `/search?${qs}` : '/search');
    },
    [router, vertical],
  );

  const pick = useCallback(
    (label: string) => {
      setText(label);
      runSearch(label);
    },
    [runSearch],
  );

  const removeRecent = useCallback((term: string) => {
    setRecent((prev) => {
      const next = prev.filter((r) => r !== term);
      persistRecent(next);
      return next;
    });
  }, []);

  const sections = useMemo<SearchSection[]>(() => {
    if (!isTyping) {
      const out: SearchSection[] = [];
      if (recent.length > 0) {
        out.push({
          title: 'Recent',
          options: recent.map((t) => ({
            id: `recent-${t}`,
            kind: 'recent',
            label: t,
            onSelect: () => pick(t),
          })),
        });
      }
      if (popular.length > 0) {
        out.push({
          title: 'Popular categories',
          layout: 'chips',
          options: popular.map((c) => ({
            id: `pop-${c.id || c.name}`,
            kind: 'popular',
            label: c.name,
            onSelect: () => pick(c.name),
          })),
        });
      }
      return out;
    }

    const out: SearchSection[] = [];
    const outlets = (suggest?.outlets || []).slice(0, 4);
    const items = (suggest?.items || []).slice(0, 5);
    const cats = (suggest?.categories || []).slice(0, 5);

    if (outlets.length > 0) {
      out.push({
        title: 'Stores & restaurants',
        options: outlets.map((o: any) => ({
          id: `o-${o.id}`,
          kind: 'outlet',
          label: o.text || o.outlet_name || o.outletName || '',
          onSelect: () => {
            setOpen(false);
            router.push(storeHref(o.id));
          },
        })),
      });
    }
    if (items.length > 0) {
      out.push({
        title: 'Products & dishes',
        options: items.map((it: any) => ({
          id: `i-${it.id}`,
          kind: 'item',
          label: it.text || it.name || '',
          price: it.base_price_inr ? `₹${Number(it.base_price_inr).toFixed(0)}` : undefined,
          onSelect: () => pick(it.text || it.name || ''),
        })),
      });
    }
    if (cats.length > 0) {
      out.push({
        title: 'Categories',
        layout: 'chips',
        options: cats.map((c: any) => ({
          id: `c-${c.id}`,
          kind: 'category',
          label: c.text || c.name || '',
          onSelect: () => pick(c.text || c.name || ''),
        })),
      });
    }
    out.push({
      title: '',
      options: [{ id: 'all', kind: 'query', label: q, onSelect: () => runSearch(q) }],
    });
    return out;
  }, [isTyping, recent, popular, suggest, q, pick, router, runSearch]);

  const flat = useMemo(() => sections.flatMap((s) => s.options), [sections]);
  const indexOf = (id: string) => flat.findIndex((o) => o.id === id);

  useEffect(() => {
    setActive(-1);
  }, []);

  useEffect(() => {
    setActive((curr) => (curr >= flat.length ? -1 : curr));
  }, [flat.length]);

  useEffect(() => {
    if (active >= 0) {
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [active, listId]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (flat.length ? (i + 1) % flat.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (flat.length ? (i <= 0 ? flat.length - 1 : i - 1) : -1));
    } else if (e.key === 'Enter' && active >= 0 && flat[active]) {
      e.preventDefault();
      flat[active].onSelect();
    }
  };

  const showPanel = open && (flat.length > 0 || (isTyping && loading));
  const noResults = isTyping && !loading && suggest && flat.length === 1;

  const rowIcon = (kind: SearchOption['kind']) =>
    kind === 'recent'
      ? Clock01Icon
      : kind === 'outlet'
        ? Store01Icon
        : kind === 'category' || kind === 'popular'
          ? ShoppingBag01Icon
          : Search01Icon;

  return (
    <div ref={rootRef} className="relative order-3 w-full md:order-2 md:flex-1">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (active >= 0 && flat[active]) flat[active].onSelect();
          else runSearch(text);
        }}
        className="flex w-full items-center gap-1 rounded-4xl border border-input bg-input/30 p-1 shadow-2xs outline-none transition-[color,background-color,border-color,box-shadow] duration-200 ease-out hover:border-ring/50 focus-within:border-ring focus-within:bg-background focus-within:ring-[3px] focus-within:ring-ring/50"
      >
        <Select
          value={vertical}
          items={SEARCH_VERTICALS}
          onValueChange={(v) => setVertical(v || 'ALL')}
        >
          <SelectTrigger
            aria-label="Search category"
            className="h-8 w-auto min-w-[72px] sm:min-w-[92px] shrink-0 rounded-4xl border-0 bg-background/80 px-2.5 text-xs font-medium shadow-none transition-colors hover:bg-muted focus-visible:border-transparent focus-visible:ring-0 sm:h-9"
          >
            <SelectValue placeholder="All" />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(SEARCH_VERTICALS).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <span aria-hidden="true" className="hidden sm:block h-5 w-px shrink-0 bg-border/80" />

        <div className="relative min-w-0 flex-1">
          <Input
            ref={inputRef}
            value={text}
            role="combobox"
            aria-expanded={showPanel}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            autoComplete="off"
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            onChange={(e) => {
              setText(e.target.value);
              setActive(-1);
              setOpen(true);
            }}
            placeholder="Search dishes, stores, groceries..."
            className="h-8 border-0 bg-transparent px-2.5 pr-8 text-sm shadow-none focus-visible:ring-0 sm:h-9 lg:pr-12"
          />
          <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {text ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setText('');
                  setSuggest(null);
                  setActive(-1);
                  inputRef.current?.focus();
                  if (pathname.startsWith('/search')) router.push('/search');
                }}
                className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" strokeWidth={2} />
              </button>
            ) : (
              <kbd className="pointer-events-none hidden rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground lg:inline">
                /
              </kbd>
            )}
          </div>
        </div>

        <Button
          type="submit"
          size="sm"
          aria-label="Search"
          className="h-8 shrink-0 gap-1.5 rounded-4xl px-2.5 transition-[background-color,transform] duration-150 active:scale-[0.98] sm:h-9 sm:px-3.5"
        >
          <HugeiconsIcon icon={Search01Icon} className="size-4" strokeWidth={2} />
          <span className="hidden sm:inline text-xs font-semibold">Search</span>
        </Button>
      </form>

      {showPanel && (
        <div className="animate-in fade-in-0 zoom-in-95 slide-in-from-top-1 duration-150 absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-border bg-popover shadow-xl">
          <ScrollArea className="max-h-[60vh] p-1.5 sm:max-h-96">
            <div id={listId} role="listbox" aria-label="Search suggestions">
              {isTyping && loading && !suggest && (
                <div className="space-y-2 p-2.5">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-5/6" />
                </div>
              )}

              {noResults && (
                <p className="px-3 py-3 text-xs text-muted-foreground">
                  No quick matches for &quot;{q}&quot;. Try searching all results.
                </p>
              )}

              {sections.map((section) => (
                <div key={section.title || 'footer'}>
                  {section.title === 'Recent' ? (
                    <SuggestionSectionTitle
                      action={
                        <button
                          type="button"
                          onClick={() => {
                            setRecent([]);
                            persistRecent([]);
                          }}
                          className="text-[10px] font-medium text-muted-foreground hover:text-foreground"
                        >
                          Clear all
                        </button>
                      }
                    >
                      {section.title}
                    </SuggestionSectionTitle>
                  ) : section.title ? (
                    <SuggestionSectionTitle>{section.title}</SuggestionSectionTitle>
                  ) : null}

                  {section.layout === 'chips' ? (
                    <div className="flex flex-wrap gap-1.5 px-2.5 pb-2 pt-0.5">
                      {section.options.map((o) => {
                        const idx = indexOf(o.id);
                        return (
                          <button
                            key={o.id}
                            id={`${listId}-${idx}`}
                            role="option"
                            aria-selected={idx === active}
                            type="button"
                            onMouseEnter={() => setActive(idx)}
                            onClick={o.onSelect}
                            className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                              idx === active
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-border bg-muted/50 hover:bg-muted'
                            }`}
                          >
                            {o.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    section.options.map((o) => {
                      const idx = indexOf(o.id);
                      const isFooter = o.kind === 'query';
                      return (
                        <div
                          key={o.id}
                          id={`${listId}-${idx}`}
                          role="option"
                          aria-selected={idx === active}
                          tabIndex={-1}
                          onMouseEnter={() => setActive(idx)}
                          onClick={o.onSelect}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              o.onSelect();
                            }
                          }}
                          className={`group flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm transition-colors ${
                            idx === active ? 'bg-muted' : ''
                          } ${isFooter ? 'mt-1 border border-dashed border-border text-primary' : ''}`}
                        >
                          <span
                            className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${
                              isFooter
                                ? 'bg-primary/10 text-primary'
                                : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            <HugeiconsIcon
                              icon={rowIcon(o.kind)}
                              className="size-3.5"
                              strokeWidth={2}
                            />
                          </span>

                          <span
                            className={`min-w-0 flex-1 truncate ${
                              isFooter ? 'text-xs font-semibold' : 'text-muted-foreground'
                            }`}
                          >
                            {isFooter ? (
                              <>Search all results for &quot;{o.label}&quot;</>
                            ) : (
                              <HighlightMatch text={o.label} query={q} />
                            )}
                          </span>

                          {o.kind === 'outlet' && (
                            <Badge variant="outline" className="shrink-0 text-[10px]">
                              Open store
                            </Badge>
                          )}
                          {o.price && (
                            <span className="shrink-0 text-xs font-semibold text-foreground">
                              {o.price}
                            </span>
                          )}
                          {o.kind === 'recent' && (
                            <button
                              type="button"
                              aria-label={`Remove ${o.label}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                removeRecent(o.label);
                              }}
                              className="shrink-0 rounded-full p-1 text-muted-foreground opacity-100 sm:opacity-0 transition hover:bg-background hover:text-foreground sm:group-hover:opacity-100 focus-visible:opacity-100"
                            >
                              <HugeiconsIcon
                                icon={Cancel01Icon}
                                className="size-3"
                                strokeWidth={2}
                              />
                            </button>
                          )}
                          {isFooter && <span className="shrink-0 text-xs">↵</span>}
                        </div>
                      );
                    })
                  )}
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

function CustomerHeaderInner() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const session = useCustomerSession();

  const [fallbackUser, setFallbackUser] = useState<any>(null);
  const [fallbackAddresses, setFallbackAddresses] = useState<any[]>([]);
  const [fallbackCartCount, setFallbackCartCount] = useState(0);

  const user = session ? session.user : fallbackUser;
  const addresses = session ? session.addresses : fallbackAddresses;
  const cartCount = session ? session.cartCount : fallbackCartCount;

  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [locationDialogOpen, setLocationDialogOpen] = useState(false);
  const [locationBusyId, setLocationBusyId] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  const refreshStandalone = useCallback(async () => {
    if (session) return;
    try {
      const me = await customerApi.getMe();
      setFallbackUser(me || null);
      if (me?.id) {
        const [addrs, cart] = await Promise.all([
          customerApi.listAddresses().catch(() => []),
          customerApi.getCart().catch(() => null),
        ]);
        setFallbackAddresses(Array.isArray(addrs) ? addrs : []);
        const count = Array.isArray(cart?.items)
          ? cart.items.reduce((s: number, i: any) => s + Number(i.quantity || 1), 0)
          : 0;
        setFallbackCartCount(count);
      } else {
        setFallbackAddresses([]);
        setFallbackCartCount(0);
      }
    } catch {
      setFallbackUser(null);
      setFallbackAddresses([]);
      setFallbackCartCount(0);
    }
  }, [session]);

  useEffect(() => {
    if (!session) {
      void refreshStandalone();
    }
  }, [session, refreshStandalone]);

  const defaultAddr = addresses.find((a) => a.isDefault || a.is_default) || addresses[0] || null;
  const locationLabel = defaultAddr
    ? `${defaultAddr.city || defaultAddr.label || 'Saved'} ${defaultAddr.postalCode || defaultAddr.postal_code || ''}`.trim()
    : 'Select delivery location';

  const userInitials = (user?.fullName || user?.email || 'AG')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase() || '')
    .join('');

  const handleLogout = async () => {
    try {
      await customerApi.logout();
    } catch {}
    if (session) {
      session.clearLocalSession();
    } else {
      setFallbackUser(null);
      setFallbackAddresses([]);
      setFallbackCartCount(0);
    }
    setCartSheetOpen(false);
    toast.add({
      title: 'Signed out',
      description: 'You can keep browsing stores as a guest.',
      type: 'info',
      timeout: 3000,
    });
    if (pathname !== '/') {
      router.push('/');
    } else {
      router.refresh();
    }
  };

  const handleSetDefaultAddress = async (addrId: string) => {
    setLocationBusyId(addrId);
    setLocationError(null);
    try {
      await customerApi.setDefaultAddress(addrId);
      if (session) {
        await session.refreshAddresses();
      } else {
        const refreshed = await customerApi.listAddresses().catch(() => []);
        setFallbackAddresses(Array.isArray(refreshed) ? refreshed : []);
      }
      setLocationDialogOpen(false);
      toast.add({
        title: 'Delivery location updated',
        description: 'Stores and delivery fees are now tailored to this address.',
        type: 'success',
        timeout: 3000,
      });
    } catch (err: any) {
      setLocationError(err?.message || 'Unable to update default delivery location.');
    } finally {
      setLocationBusyId(null);
    }
  };

  const isRidesPage = pathname.startsWith('/rides');
  const activeVertical = searchParams.get('vertical') || 'ALL';
  const activeRideVehicle = searchParams.get('vehicle') || 'AUTO';

  const shopSubNav = [
    {
      href: '/',
      label: 'Discover Stores',
      icon: Store01Icon,
      isActive: pathname === '/' && activeVertical === 'ALL',
    },
    {
      href: '/?vertical=FOOD',
      label: 'Restaurants & Food',
      icon: Restaurant01Icon,
      isActive: pathname === '/' && activeVertical === 'FOOD',
    },
    {
      href: '/?vertical=GROCERY',
      label: 'Quick Mart',
      icon: ShoppingBag01Icon,
      isActive: pathname === '/' && activeVertical === 'GROCERY',
    },
    {
      href: '/?vertical=HOME_MADE',
      label: 'Home Kitchens',
      icon: Home01Icon,
      isActive: pathname === '/' && activeVertical === 'HOME_MADE',
    },
  ];

  return (
    <>
      <header className="relative w-full border-b border-border bg-background md:sticky md:top-2.5 md:z-40 md:border-b-0 md:bg-transparent md:px-6">
        <div className="md:mx-auto md:max-w-7xl md:rounded-2xl md:border md:border-border/80 md:bg-card/95 md:backdrop-blur-md md:shadow-sm">
          {/* Primary Header Bar */}
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
            {/* Brand + Clear 2-Mode Switcher Card (Food & Mart vs Rides) */}
            <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink-0">
              <Link
                href="/"
                className="flex items-center gap-1.5 sm:gap-2 font-bold text-sm sm:text-lg tracking-tight shrink-0"
              >
                <span className="flex size-7 sm:size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold shadow-xs">
                  A
                </span>
                <span className="hidden sm:inline">AllGo</span>
              </Link>

              {/* Primary Mode Pill Card */}
              <div
                role="tablist"
                aria-label="Service mode"
                className="flex items-center rounded-xl border border-border/70 bg-muted/60 p-0.5 text-[11px] sm:text-xs font-semibold"
              >
                <Link
                  href="/"
                  role="tab"
                  aria-selected={!isRidesPage}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 transition-all whitespace-nowrap ${
                    !isRidesPage
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <HugeiconsIcon
                    icon={ShoppingBag01Icon}
                    className="size-3 sm:size-3.5 shrink-0"
                    strokeWidth={2}
                  />
                  <span>Food &amp; Mart</span>
                </Link>
                <Link
                  href="/rides"
                  role="tab"
                  aria-selected={isRidesPage}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 transition-all whitespace-nowrap ${
                    isRidesPage
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <HugeiconsIcon
                    icon={Motorbike01Icon}
                    className="size-3 sm:size-3.5 shrink-0"
                    strokeWidth={2}
                  />
                  <span>Book Ride</span>
                </Link>
              </div>
            </div>

            {/* Center Area: Wide Search Card in Shop Mode OR Quick Ride Status Banner Card in Rides Mode */}
            {!isRidesPage ? (
              <HeaderSearch />
            ) : (
              <>
                <div className="hidden md:flex flex-1 max-w-2xl items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex size-2 shrink-0 rounded-full bg-amber-500" />
                    <span className="truncate text-xs font-semibold text-foreground">
                      Instant Bike, Auto &amp; Cab pickups across Chennai
                    </span>
                  </div>
                  <Badge variant="outline" className="shrink-0 bg-background text-[10px]">
                    Zero Surge Base Fares
                  </Badge>
                </div>
                <div className="order-3 flex w-full items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 md:hidden">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex size-2 shrink-0 rounded-full bg-amber-500" />
                    <span className="truncate text-[11px] font-semibold text-foreground">
                      Instant Bike, Auto &amp; Cab pickups
                    </span>
                  </div>
                  <Badge variant="outline" className="shrink-0 bg-background text-[10px]">
                    Zero Surge
                  </Badge>
                </div>
              </>
            )}

            {/* Right Action Cluster: Orders (in Shop), Cart, Account */}
            <div className="order-2 flex shrink-0 items-center gap-1 sm:gap-2 md:order-3">
              {user ? (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 sm:h-9 gap-1.5 sm:gap-2 rounded-xl border-border/70 px-1.5 sm:px-2.5"
                      />
                    }
                  >
                    <Avatar size="sm">
                      <AvatarFallback className="bg-primary/15 text-primary text-[10px] font-bold">
                        {userInitials || 'AG'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="hidden sm:flex flex-col items-start text-left">
                      <span className="text-[10px] text-muted-foreground leading-none">
                        {user.fullName?.split(' ')[0] || 'Customer'}
                      </span>
                      <span className="text-xs font-semibold leading-tight">Account</span>
                    </div>
                    {session?.sessionLoaded &&
                      (!user.fullName ||
                        !user.email ||
                        !user.phone ||
                        (session?.addresses?.length ?? 0) === 0) && (
                        <span
                          className="ml-0.5 size-2 rounded-full bg-amber-500"
                          title="Complete your profile setup"
                        />
                      )}
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <div className="px-2.5 py-2">
                      <p className="text-xs font-semibold">{user.fullName || 'AllGo Member'}</p>
                      {user.handle && (
                        <p className="text-[11px] font-medium text-primary truncate">
                          @{user.handle}
                        </p>
                      )}
                      <p className="text-[11px] text-muted-foreground truncate">
                        {user.email || user.phone || 'Signed in'}
                      </p>
                    </div>
                    {session?.sessionLoaded &&
                      (!user.fullName ||
                        !user.email ||
                        !user.phone ||
                        (session?.addresses?.length ?? 0) === 0) && (
                        <>
                          <DropdownMenuSeparator />
                          <div className="p-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                window.dispatchEvent(new CustomEvent('allgo:open-onboarding'))
                              }
                              className="w-full rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-left transition-colors hover:bg-amber-500/15"
                            >
                              <p className="text-[11px] font-semibold text-amber-950 dark:text-amber-200">
                                Complete your profile
                              </p>
                              <p className="mt-0.5 text-[10px] text-amber-900/80 dark:text-amber-300/80">
                                Add missing details &amp; delivery address to order faster.
                              </p>
                            </button>
                          </div>
                        </>
                      )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem render={<Link href="/account" />}>
                      My Account
                    </DropdownMenuItem>
                    {user.handle && (
                      <DropdownMenuItem render={<Link href={`/@${user.handle}`} />}>
                        View Public Profile
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem render={<Link href="/subscriptions" />}>
                      Subscriptions
                    </DropdownMenuItem>
                    <DropdownMenuItem render={<Link href="/orders" />}>
                      My Food &amp; Mart Orders
                    </DropdownMenuItem>
                    <DropdownMenuItem render={<Link href="/rides" />}>
                      My Rides &amp; Bookings
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setLocationDialogOpen(true)}>
                      Saved Addresses
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                      Sign Out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button
                  nativeButton={false}
                  size="sm"
                  variant="default"
                  className="h-8 sm:h-9 gap-1.5 rounded-xl px-2.5 sm:px-3.5 text-[11px] sm:text-xs font-semibold"
                  render={<Link href="/login" />}
                >
                  <HugeiconsIcon icon={UserIcon} className="size-3.5 shrink-0" strokeWidth={2} />
                  <span className="sm:hidden">Sign In / Up</span>
                  <span className="hidden sm:inline">Sign In / Sign Up</span>
                </Button>
              )}

              {!isRidesPage && (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        nativeButton={false}
                        variant="ghost"
                        size="sm"
                        className="hidden xl:inline-flex h-9 gap-1.5 rounded-xl text-xs"
                        render={<Link href="/orders" />}
                      />
                    }
                  >
                    <HugeiconsIcon
                      icon={PackageIcon}
                      className="size-4 text-muted-foreground"
                      strokeWidth={2}
                    />
                    <span>Orders</span>
                  </TooltipTrigger>
                  <TooltipContent>Track active orders &amp; invoices</TooltipContent>
                </Tooltip>
              )}

              {(!isRidesPage || cartCount > 0) && (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant={cartCount > 0 ? 'default' : 'outline'}
                        size="sm"
                        className="h-8 sm:h-9 gap-1 sm:gap-1.5 rounded-xl px-1.5 min-[380px]:px-2 sm:px-3"
                        onClick={() => {
                          if (pathname.startsWith('/checkout')) {
                            router.push('/checkout');
                          } else {
                            setCartSheetOpen(true);
                          }
                        }}
                      />
                    }
                  >
                    <HugeiconsIcon icon={ShoppingCart01Icon} className="size-4" strokeWidth={2} />
                    <span className="hidden sm:inline">Cart</span>
                    <Badge
                      variant={cartCount > 0 ? 'secondary' : 'outline'}
                      className="px-1.5 py-0 text-[10px] font-bold"
                    >
                      {cartCount}
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>Quick view cart</TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>

          {/* Mobile Delivery Location Bar (Shop mode only) */}
          {!isRidesPage && (
            <div className="border-t border-border/50 bg-muted/20 px-3 py-1.5 md:hidden">
              <button
                type="button"
                onClick={() => setLocationDialogOpen(true)}
                className="flex w-full items-center justify-between text-xs"
              >
                <span className="flex items-center gap-1.5 text-muted-foreground truncate">
                  <HugeiconsIcon
                    icon={Location01Icon}
                    className="size-3.5 text-primary shrink-0"
                    strokeWidth={2}
                  />
                  <span>Delivering to:</span>
                  <strong className="text-foreground truncate">{locationLabel}</strong>
                </span>
                <span className="text-primary font-semibold shrink-0 ml-2">Change</span>
              </button>
            </div>
          )}

          {/* Focused Mode-Specific Sub-Bar */}
          <div className="border-t border-border/60 bg-muted/25 md:rounded-b-2xl">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 py-1.5 sm:px-4">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {!isRidesPage
                  ? shopSubNav.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          item.isActive
                            ? 'bg-primary text-primary-foreground shadow-2xs'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                      >
                        <HugeiconsIcon icon={item.icon} className="size-3.5" strokeWidth={2} />
                        <span>{item.label}</span>
                      </Link>
                    ))
                  : RIDE_MODE_LINKS.map((rideOpt) => {
                      const active = activeRideVehicle === rideOpt.key;
                      return (
                        <Link
                          key={rideOpt.key}
                          href={`/rides?vehicle=${rideOpt.key}`}
                          className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-amber-500 text-slate-950 font-semibold shadow-2xs'
                              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                          }`}
                        >
                          <HugeiconsIcon icon={rideOpt.icon} className="size-3.5" strokeWidth={2} />
                          <span>{rideOpt.label}</span>
                          <span
                            className={`text-[10px] ${
                              active ? 'text-slate-900/80' : 'text-muted-foreground'
                            }`}
                          >
                            {rideOpt.eta}
                          </span>
                        </Link>
                      );
                    })}
              </div>

              {/* Desktop Delivery Address Card & Right Utility Pills */}
              <div className="hidden md:flex shrink-0 items-center gap-2">
                {!isRidesPage ? (
                  <>
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <button
                            type="button"
                            onClick={() => setLocationDialogOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                          />
                        }
                      >
                        <HugeiconsIcon
                          icon={Location01Icon}
                          className="size-3.5 shrink-0 text-primary"
                          strokeWidth={2}
                        />
                        <span className="text-muted-foreground">To:</span>
                        <span className="max-w-36 truncate font-semibold">{locationLabel}</span>
                      </TooltipTrigger>
                      <TooltipContent>Change delivery address</TooltipContent>
                    </Tooltip>
                    <Link
                      href="/rides"
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 transition-colors"
                    >
                      <HugeiconsIcon icon={Motorbike01Icon} className="size-3.5" />
                      <span>Need a Ride?</span>
                      <HugeiconsIcon icon={ArrowRight01Icon} className="size-3" />
                    </Link>
                  </>
                ) : (
                  <Link
                    href="/"
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
                  >
                    <HugeiconsIcon icon={Restaurant01Icon} className="size-3.5 text-primary" />
                    <span>Order Food &amp; Mart</span>
                    <HugeiconsIcon icon={ArrowRight01Icon} className="size-3" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Delivery Location Dialog */}
        <Dialog open={locationDialogOpen} onOpenChange={setLocationDialogOpen}>
          <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Choose your delivery location</DialogTitle>
              <DialogDescription>
                Delivery availability, fees, and store ETAs are tailored to your selected address.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              {locationError && (
                <Alert variant="destructive">
                  <AlertDescription className="text-xs">{locationError}</AlertDescription>
                </Alert>
              )}
              {!user ? (
                <Empty className="border p-6 bg-muted/20">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <HugeiconsIcon icon={Location01Icon} />
                    </EmptyMedia>
                    <EmptyTitle className="text-base">Sign in for saved addresses</EmptyTitle>
                    <EmptyDescription>
                      Sign in to access your saved delivery addresses and one-tap checkout.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent className="flex-row justify-center gap-2">
                    <Button
                      nativeButton={false}
                      size="sm"
                      render={<Link href="/login" onClick={() => setLocationDialogOpen(false)} />}
                    >
                      Sign In
                    </Button>
                    <Button
                      nativeButton={false}
                      size="sm"
                      variant="outline"
                      render={<Link href="/signup" onClick={() => setLocationDialogOpen(false)} />}
                    >
                      Sign Up
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : addresses.length === 0 ? (
                <Empty className="border p-6 bg-muted/20">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <HugeiconsIcon icon={Location01Icon} />
                    </EmptyMedia>
                    <EmptyTitle className="text-base">No saved addresses yet</EmptyTitle>
                    <EmptyDescription>
                      Add your home or work address for faster delivery &amp; accurate ETAs.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      nativeButton={false}
                      size="sm"
                      render={<Link href="/account" onClick={() => setLocationDialogOpen(false)} />}
                    >
                      Add Delivery Address
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : (
                <ScrollArea className="max-h-64 pr-1">
                  <RadioGroup
                    value={defaultAddr?.id || ''}
                    onValueChange={(val) => {
                      if (val && val !== defaultAddr?.id) {
                        void handleSetDefaultAddress(val);
                      }
                    }}
                    className="gap-2"
                  >
                    {addresses.map((addr) => {
                      const isDef = Boolean(addr.isDefault || addr.is_default);
                      return (
                        <label
                          key={addr.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors ${
                            isDef
                              ? 'border-primary bg-primary/5'
                              : 'border-border hover:bg-muted/40'
                          }`}
                        >
                          <RadioGroupItem
                            value={addr.id}
                            disabled={locationBusyId === addr.id}
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2 font-semibold">
                              <span>{addr.label || 'Address'}</span>
                              {isDef && (
                                <Badge variant="secondary" className="gap-1 text-[10px]">
                                  <HugeiconsIcon
                                    icon={CheckmarkCircle02Icon}
                                    className="size-3 text-primary"
                                  />
                                  Default
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {addr.addressLine1 || addr.address_line1}
                              {addr.city ? `, ${addr.city}` : ''}{' '}
                              {addr.postalCode || addr.postal_code || ''}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </RadioGroup>
                </ScrollArea>
              )}
              {user && (
                <Button
                  nativeButton={false}
                  variant="outline"
                  size="sm"
                  className="w-full"
                  render={<Link href="/account" onClick={() => setLocationDialogOpen(false)} />}
                >
                  Manage &amp; Add Addresses
                </Button>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </header>

      <CartSheet
        open={cartSheetOpen}
        onOpenChange={setCartSheetOpen}
        isAuthenticated={Boolean(user?.id)}
      />
    </>
  );
}

export function CustomerHeader() {
  return (
    <Suspense
      fallback={
        <header className="relative w-full border-b border-border bg-background md:sticky md:top-2.5 md:z-40 md:border-b-0 md:bg-transparent md:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-3 py-2.5 sm:px-4 md:rounded-2xl md:border md:border-border/80 md:bg-card/95 md:shadow-md">
            <span className="font-bold text-base sm:text-lg">AllGo</span>
            <Skeleton className="h-8 w-40 sm:w-48" />
          </div>
        </header>
      }
    >
      <CustomerHeaderInner />
    </Suspense>
  );
}
