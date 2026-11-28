'use client';

import { useCustomerSession } from '@/components/CustomerSessionContext';
import {
  type NotificationLevel,
  SubscribeButton,
  formatSubscriberCount,
} from '@/components/SubscribeButton';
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
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@allgo/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';

interface HandleProfileViewProps {
  rawHandle: string;
  expectedKind?: 'USER' | 'BRAND';
}

export function HandleProfileView({ rawHandle, expectedKind }: HandleProfileViewProps) {
  const session = useCustomerSession();
  const cleanHandle = decodeURIComponent(rawHandle || '')
    .replace(/^@+/, '')
    .trim();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [entityType, setEntityType] = useState<'BRAND' | 'OUTLET' | 'USER' | null>(null);
  const [channel, setChannel] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [subState, setSubState] = useState<{
    isSubscribed: boolean;
    notificationLevel: NotificationLevel;
  }>({ isSubscribed: false, notificationLevel: 'ALL' });
  const [addingItemId, setAddingItemId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setNotFound(false);
      try {
        if (expectedKind === 'USER') {
          const prof = await customerApi.getPublicUserProfile(cleanHandle);
          if (!cancelled) {
            setEntityType('USER');
            setUserProfile(prof);
          }
          return;
        }

        const resolved = await customerApi.resolveHandle(cleanHandle);
        if (cancelled) return;
        setEntityType(resolved.type);

        if (resolved.type === 'USER') {
          const prof = await customerApi.getPublicUserProfile(cleanHandle);
          if (!cancelled) setUserProfile(prof);
        } else {
          const ch = await customerApi.getChannelByHandle(cleanHandle);
          if (cancelled) return;
          setChannel(ch);

          if (session?.user?.id) {
            try {
              const subs = await customerApi.listSubscriptions();
              const match = Array.isArray(subs)
                ? subs.find((s: any) => s.targetId === ch.id)
                : null;
              if (!cancelled && match) {
                setSubState({
                  isSubscribed: true,
                  notificationLevel: match.notificationLevel || 'ALL',
                });
              } else if (!cancelled && ch.subscription) {
                setSubState({
                  isSubscribed: Boolean(ch.subscription.isSubscribed),
                  notificationLevel: ch.subscription.notificationLevel || 'ALL',
                });
              }
            } catch {
              // ignore
            }
          }
        }
      } catch {
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (cleanHandle) {
      void load();
    } else {
      setNotFound(true);
      setLoading(false);
    }
    return () => {
      cancelled = true;
    };
  }, [cleanHandle, expectedKind, session?.user?.id]);

  const handleAddToCart = async (outletId: string, itemId: string, itemName: string) => {
    if (!session?.user?.id) {
      toast.add({
        title: 'Sign in to add items',
        description: 'Sign in to add items from this store to your cart.',
        type: 'info',
        timeout: 2500,
      });
      return;
    }
    setAddingItemId(itemId);
    try {
      await customerApi.addToCart(outletId, itemId, 1);
      notifyCartUpdated();
      toast.add({
        title: 'Added to cart',
        description: `${itemName} added to your cart.`,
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
      setAddingItemId(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-6 space-y-6">
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="flex items-center gap-4">
          <Skeleton className="size-20 rounded-full" />
          <div className="space-y-2 flex-1">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-72" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (notFound || (!channel && !userProfile)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <Empty className="border bg-background py-14">
          <EmptyHeader>
            <EmptyTitle>@{cleanHandle} not found</EmptyTitle>
            <EmptyDescription>
              No user profile, brand channel, or store outlet matches @{cleanHandle}.
            </EmptyDescription>
          </EmptyHeader>
          <Button nativeButton={false} render={<Link href="/" />}>
            Explore AllGo
          </Button>
        </Empty>
      </div>
    );
  }

  // ==================== USER PUBLIC PROFILE ====================
  if (entityType === 'USER' && userProfile) {
    const initials = (userProfile.fullName || 'AG')
      .split(' ')
      .map((w: string) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    return (
      <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
        <div className="relative overflow-hidden rounded-2xl border border-border/70 bg-card">
          <div
            className="h-36 sm:h-44 w-full bg-gradient-to-r from-primary/20 via-primary/10 to-amber-500/15 bg-cover bg-center"
            style={
              userProfile.bannerUrl
                ? { backgroundImage: `url(${userProfile.bannerUrl})` }
                : undefined
            }
          />
          <div className="px-5 pb-6 pt-4 sm:px-8">
            <div className="-mt-12 sm:-mt-14 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <Avatar className="size-20 sm:size-24 border-4 border-background shadow-md">
                  <AvatarFallback className="bg-primary text-primary-foreground text-xl font-bold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="pb-1">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                    {userProfile.fullName}
                  </h1>
                  <p className="text-sm font-medium text-primary">@{userProfile.handle}</p>
                </div>
              </div>
              {session?.user?.id === userProfile.id && (
                <Button
                  nativeButton={false}
                  variant="outline"
                  size="sm"
                  render={<Link href="/account" />}
                >
                  Edit Profile
                </Button>
              )}
            </div>

            {userProfile.isPublicProfile === false ? (
              <div className="mt-6 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                This user&apos;s profile is set to private.
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {userProfile.bio && (
                  <p className="text-sm text-foreground/90 max-w-2xl whitespace-pre-line">
                    {userProfile.bio}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Member since{' '}
                    {new Date(userProfile.createdAt).toLocaleDateString('en-IN', {
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                  <span>·</span>
                  <span>{userProfile.subscriptions?.length || 0} Subscriptions</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {userProfile.isPublicProfile !== false && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Subscribed Brands &amp; Stores</CardTitle>
              <CardDescription>Channels @{userProfile.handle} follows on AllGo</CardDescription>
            </CardHeader>
            <CardContent>
              {!userProfile.subscriptions || userProfile.subscriptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No public subscriptions yet.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {userProfile.subscriptions.map((sub: any) => (
                    <Link
                      key={sub.id}
                      href={sub.handle ? `/@${sub.handle}` : '/'}
                      className="flex items-center gap-3 rounded-xl border border-border/70 p-3 transition-colors hover:bg-accent/50"
                    >
                      <Avatar className="size-10">
                        <AvatarFallback className="bg-primary/10 text-primary font-bold text-xs">
                          {(sub.name || 'S').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {sub.name} {sub.isVerified ? '✓' : ''}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {sub.handle ? `@${sub.handle}` : sub.targetType} ·{' '}
                          {formatSubscriberCount(sub.subscriberCount || 0)} subscribers
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  // ==================== BRAND / STORE YOUTUBE-STYLE CHANNEL ====================
  const ch = channel;
  const targetType = ch.channelType === 'BRAND' ? 'MERCHANT' : 'OUTLET';
  const primaryOutletId = ch.outlets?.[0]?.id;
  const brandInitials = (ch.name || 'B').slice(0, 2).toUpperCase();

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-6">
      {/* Channel Banner & Header */}
      <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-xs">
        <div
          className="h-36 sm:h-52 w-full bg-gradient-to-r from-slate-900 via-primary/80 to-amber-600 bg-cover bg-center"
          style={ch.bannerUrl ? { backgroundImage: `url(${ch.bannerUrl})` } : undefined}
        />

        <div className="px-5 py-5 sm:px-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <Avatar className="size-16 sm:size-20 border-2 border-background shadow-sm shrink-0">
              {ch.logoUrl ? (
                <img src={ch.logoUrl} alt={ch.name} className="size-full object-cover" />
              ) : (
                <AvatarFallback className="bg-primary text-primary-foreground text-xl font-bold">
                  {brandInitials}
                </AvatarFallback>
              )}
            </Avatar>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{ch.name}</h1>
                {ch.isVerified && (
                  <Badge variant="secondary" className="text-[11px] font-semibold">
                    ✓ Verified Brand
                  </Badge>
                )}
                <Badge variant="outline" className="text-[10px]">
                  {ch.channelType === 'BRAND' ? 'Brand Channel' : 'Store Outlet'}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">@{ch.handle}</span>
                <span>·</span>
                <span>{formatSubscriberCount(ch.subscriberCount || 0)} subscribers</span>
                <span>·</span>
                <span>
                  {ch.outlets?.length || 0} {ch.outlets?.length === 1 ? 'outlet' : 'outlets'}
                </span>
              </div>
              {ch.tagline && (
                <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 max-w-2xl">
                  {ch.tagline}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <SubscribeButton
              targetType={targetType}
              targetId={ch.id}
              channelName={ch.name}
              initialSubscribed={subState.isSubscribed}
              initialNotificationLevel={subState.notificationLevel}
              initialSubscriberCount={ch.subscriberCount || 0}
              onSubscriptionChange={(next) => {
                setSubState({
                  isSubscribed: next.isSubscribed,
                  notificationLevel: next.notificationLevel,
                });
                setChannel((prev: any) =>
                  prev ? { ...prev, subscriberCount: next.subscriberCount } : prev,
                );
              }}
            />
            {primaryOutletId && (
              <Button
                nativeButton={false}
                variant="outline"
                className="rounded-full"
                render={<Link href={storeHref(primaryOutletId)} />}
              >
                Order Now
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Channel Tabs */}
      <Tabs defaultValue="home" className="space-y-4">
        <TabsList className="w-full justify-start overflow-x-auto no-scrollbar sm:w-fit">
          <TabsTrigger value="home">Home</TabsTrigger>
          <TabsTrigger value="items">Menu &amp; Products ({ch.items?.length || 0})</TabsTrigger>
          <TabsTrigger value="outlets">Outlets ({ch.outlets?.length || 0})</TabsTrigger>
          <TabsTrigger value="about">About</TabsTrigger>
        </TabsList>

        <TabsContent value="home" className="space-y-6">
          {ch.description && (
            <Card>
              <CardContent className="pt-5">
                <p className="text-sm text-muted-foreground line-clamp-3">{ch.description}</p>
              </CardContent>
            </Card>
          )}

          <div>
            <h2 className="text-base font-semibold mb-3">Featured from {ch.name}</h2>
            {!ch.items || ch.items.length === 0 ? (
              <Empty className="border bg-background py-10">
                <EmptyHeader>
                  <EmptyTitle>No items published yet</EmptyTitle>
                  <EmptyDescription>
                    Subscribe to get notified when {ch.name} adds new items or offers.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {ch.items.slice(0, 12).map((item: any) => (
                  <Card key={item.id} className="overflow-hidden flex flex-col justify-between">
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-sm font-semibold">{item.name}</CardTitle>
                          <CardDescription className="text-xs">
                            {item.categoryName} · {item.outletName}
                          </CardDescription>
                        </div>
                        <Badge
                          variant={item.isVeg ? 'secondary' : 'outline'}
                          className="text-[10px]"
                        >
                          {item.isVeg ? 'VEG' : 'NON-VEG'}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0 flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">₹{item.priceInr}</span>
                      <Button
                        size="sm"
                        disabled={addingItemId === item.id}
                        onClick={() => handleAddToCart(item.outletId, item.id, item.name)}
                      >
                        {addingItemId === item.id ? 'Adding...' : 'Add to Cart'}
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="items">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(ch.items || []).map((item: any) => (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm font-semibold">{item.name}</CardTitle>
                      <CardDescription className="text-xs">
                        {item.categoryName} · {item.outletName}
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      ₹{item.priceInr}
                    </Badge>
                  </div>
                  {item.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                      {item.description}
                    </p>
                  )}
                </CardHeader>
                <CardContent className="pt-0 flex justify-end">
                  <Button
                    size="sm"
                    disabled={addingItemId === item.id}
                    onClick={() => handleAddToCart(item.outletId, item.id, item.name)}
                  >
                    {addingItemId === item.id ? 'Adding...' : 'Add to Cart'}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="outlets">
          <div className="grid gap-4 md:grid-cols-2">
            {(ch.outlets || []).map((outlet: any) => (
              <Card key={outlet.id}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{outlet.name}</CardTitle>
                    <Badge variant={outlet.isOpen ? 'default' : 'secondary'}>
                      {outlet.isOpen ? 'Open' : 'Closed'}
                    </Badge>
                  </div>
                  {outlet.handle && (
                    <CardDescription className="text-xs text-primary">
                      @{outlet.handle}
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-muted-foreground">
                  <p>{outlet.address}</p>
                  <div className="flex items-center justify-between">
                    <span>Prep time: ~{outlet.prepTimeMinutes} mins</span>
                    <Button
                      nativeButton={false}
                      size="sm"
                      render={<Link href={storeHref(outlet.id)} />}
                    >
                      Visit Store
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="about">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">About {ch.name}</CardTitle>
              <CardDescription>@{ch.handle}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="whitespace-pre-line text-foreground/90">
                {ch.description || ch.tagline || 'No channel description provided yet.'}
              </p>
              {Array.isArray(ch.categoryTags) && ch.categoryTags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {ch.categoryTags.map((tag: string) => (
                    <Badge key={tag} variant="secondary">
                      #{tag}
                    </Badge>
                  ))}
                </div>
              )}
              <div className="grid gap-2 pt-2 border-t border-border/60 text-xs text-muted-foreground sm:grid-cols-2">
                <div>
                  <span className="font-medium text-foreground">Business Name:</span>{' '}
                  {ch.businessName}
                </div>
                <div>
                  <span className="font-medium text-foreground">Joined AllGo:</span>{' '}
                  {ch.joinedAt
                    ? new Date(ch.joinedAt).toLocaleDateString('en-IN', {
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'Active'}
                </div>
                {ch.websiteUrl && (
                  <div>
                    <span className="font-medium text-foreground">Website:</span>{' '}
                    <a
                      href={ch.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                    >
                      {ch.websiteUrl}
                    </a>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
