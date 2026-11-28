'use client';

import { useCustomerSession } from '@/components/CustomerSessionContext';
import { formatSubscriberCount } from '@/components/SubscribeButton';
import { customerApi, notifyCartUpdated } from '@/lib/api';
import { storeHref } from '@/lib/store-ref';
import {
  Avatar,
  AvatarFallback,
  Badge,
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
  EmptyTitle,
  Skeleton,
  toast,
} from '@allgo/ui';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

const VERTICAL_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'FOOD', label: 'Food' },
  { key: 'GROCERY', label: 'Quick Mart' },
  { key: 'HOME_MADE', label: 'Home Kitchen' },
];

export default function SubscriptionsPage() {
  const session = useCustomerSession();
  const [channels, setChannels] = useState<any[]>([]);
  const [feedItems, setFeedItems] = useState<any[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [verticalFilter, setVerticalFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!session?.user?.id) {
      setChannels([]);
      setFeedItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [subs, feed] = await Promise.all([
        customerApi.listSubscriptions().catch(() => []),
        customerApi
          .getSubscriptionsFeed({
            channelId: selectedChannelId || undefined,
            verticalType: verticalFilter !== 'ALL' ? verticalFilter : undefined,
            limit: 36,
          })
          .catch(() => ({ items: [] })),
      ]);
      setChannels(Array.isArray(subs) ? subs : []);
      setFeedItems(Array.isArray(feed?.items) ? feed.items : []);
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id, selectedChannelId, verticalFilter]);

  useEffect(() => {
    if (session?.sessionLoaded) {
      void loadData();
    }
  }, [session?.sessionLoaded, loadData]);

  useEffect(() => {
    const onUpdated = () => {
      void loadData();
    };
    window.addEventListener('allgo:subscriptions-updated', onUpdated);
    return () => window.removeEventListener('allgo:subscriptions-updated', onUpdated);
  }, [loadData]);

  const handleAddToCart = async (outletId: string, itemId: string, name: string) => {
    setAddingId(itemId);
    try {
      await customerApi.addToCart(outletId, itemId, 1);
      notifyCartUpdated();
      toast.add({
        title: 'Added to cart',
        description: `${name} added to your cart.`,
        type: 'success',
        timeout: 2200,
      });
    } catch (err: any) {
      toast.add({
        title: 'Could not add item',
        description: err?.message || 'Please try again.',
        type: 'error',
        timeout: 3000,
      });
    } finally {
      setAddingId(null);
    }
  };

  if (session?.sessionLoaded && !session?.user?.id) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <Empty className="border bg-background py-14">
          <EmptyHeader>
            <EmptyTitle>Sign in to see your Subscriptions</EmptyTitle>
            <EmptyDescription>
              Subscribe to your favorite stores &amp; brands to get a personalized feed of new items
              and offers.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center gap-3">
            <Button nativeButton={false} render={<Link href="/login" />}>
              Sign In
            </Button>
            <Button nativeButton={false} variant="outline" render={<Link href="/" />}>
              Explore Stores
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Subscriptions</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Fresh items and updates from stores &amp; brands you follow.
          </p>
        </div>
        <Button nativeButton={false} variant="outline" size="sm" render={<Link href="/" />}>
          Discover More Stores
        </Button>
      </div>

      {/* Subscribed Channels Strip (YouTube-style) */}
      {loading && channels.length === 0 ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {['ch-1', 'ch-2', 'ch-3', 'ch-4', 'ch-5', 'ch-6'].map((skKey) => (
            <Skeleton key={skKey} className="h-24 w-24 shrink-0 rounded-2xl" />
          ))}
        </div>
      ) : channels.length === 0 ? (
        <Empty className="border bg-background py-14">
          <EmptyHeader>
            <EmptyTitle>No subscriptions yet</EmptyTitle>
            <EmptyDescription>
              Hit Subscribe on any store or brand channel to build your personal feed.
            </EmptyDescription>
          </EmptyHeader>
          <Button nativeButton={false} render={<Link href="/" />}>
            Browse Stores
          </Button>
        </Empty>
      ) : (
        <>
          <div className="flex items-center gap-3 overflow-x-auto pb-2 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedChannelId(null)}
              className={`shrink-0 rounded-2xl border px-4 py-3 text-xs font-semibold transition-colors ${
                selectedChannelId === null
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border/70 bg-card hover:bg-accent/50'
              }`}
            >
              All Channels ({channels.length})
            </button>
            {channels.map((ch) => {
              const active = selectedChannelId === ch.targetId;
              return (
                <div
                  key={ch.id}
                  className={`shrink-0 flex items-center gap-2.5 rounded-2xl border px-3 py-2 transition-colors ${
                    active
                      ? 'border-primary bg-primary/10'
                      : 'border-border/70 bg-card hover:bg-accent/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedChannelId(active ? null : ch.targetId)}
                    className="flex items-center gap-2.5 text-left"
                  >
                    <div className="relative">
                      <Avatar className="size-10">
                        {ch.logoUrl ? (
                          <img src={ch.logoUrl} alt={ch.name} className="size-full object-cover" />
                        ) : (
                          <AvatarFallback className="bg-primary/15 text-primary text-xs font-bold">
                            {(ch.name || 'S').slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        )}
                      </Avatar>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background ${
                          ch.isOpen ? 'bg-emerald-500' : 'bg-muted-foreground'
                        }`}
                      />
                    </div>
                    <div className="max-w-[140px]">
                      <p className="truncate text-xs font-semibold">
                        {ch.name} {ch.isVerified ? '✓' : ''}
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {ch.handle
                          ? `@${ch.handle}`
                          : formatSubscriberCount(ch.subscriberCount || 0)}
                      </p>
                    </div>
                  </button>
                  {ch.handle && (
                    <Link
                      href={`/@${ch.handle}`}
                      className="rounded-lg px-1.5 py-1 text-[10px] font-medium text-primary hover:bg-primary/10"
                      title={`Open @${ch.handle} channel`}
                    >
                      Channel
                    </Link>
                  )}
                </div>
              );
            })}
          </div>

          {/* Vertical filter pills */}
          <div className="flex flex-wrap items-center gap-2">
            {VERTICAL_FILTERS.map((v) => (
              <Button
                key={v.key}
                type="button"
                size="sm"
                variant={verticalFilter === v.key ? 'default' : 'outline'}
                className="rounded-full text-xs"
                onClick={() => setVerticalFilter(v.key)}
              >
                {v.label}
              </Button>
            ))}
          </div>

          {/* Relevant Feed */}
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {['fd-1', 'fd-2', 'fd-3', 'fd-4', 'fd-5', 'fd-6'].map((skKey) => (
                <Skeleton key={skKey} className="h-44 rounded-2xl" />
              ))}
            </div>
          ) : feedItems.length === 0 ? (
            <Empty className="border bg-background py-12">
              <EmptyHeader>
                <EmptyTitle>No items match this filter</EmptyTitle>
                <EmptyDescription>
                  Try selecting &quot;All&quot; or subscribing to more stores.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {feedItems.map((item) => (
                <Card key={item.id} className="flex flex-col justify-between overflow-hidden">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Link
                        href={
                          item.merchantHandle
                            ? `/@${item.merchantHandle}`
                            : storeHref(item.outletId)
                        }
                        className="flex items-center gap-2 min-w-0 hover:underline"
                      >
                        <Avatar className="size-6 shrink-0">
                          <AvatarFallback className="bg-primary/10 text-primary text-[10px] font-bold">
                            {(item.brandName || item.outletName || 'S').slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate text-xs font-medium text-muted-foreground">
                          {item.brandName || item.outletName}{' '}
                          {item.merchantHandle ? `(@${item.merchantHandle})` : ''}
                        </span>
                      </Link>
                      <Badge
                        variant={item.isVeg ? 'secondary' : 'outline'}
                        className="text-[10px] shrink-0"
                      >
                        {item.isVeg ? 'VEG' : 'NON-VEG'}
                      </Badge>
                    </div>
                    <CardTitle className="text-sm font-semibold">{item.name}</CardTitle>
                    <CardDescription className="text-xs line-clamp-2">
                      {item.description || `${item.categoryName} · ${item.outletName}`}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">₹{item.priceInr}</span>
                    <div className="flex items-center gap-2">
                      <Button
                        nativeButton={false}
                        variant="ghost"
                        size="sm"
                        render={<Link href={storeHref(item.outletId)} />}
                      >
                        Store
                      </Button>
                      <Button
                        size="sm"
                        disabled={addingId === item.id}
                        onClick={() => handleAddToCart(item.outletId, item.id, item.name)}
                      >
                        {addingId === item.id ? 'Adding...' : 'Add'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
