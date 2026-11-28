'use client';

import { formatVerticalLabel } from '@/components/VegBadge';
import { customerApi } from '@/lib/api';
import { storeHref } from '@/lib/store-ref';
import {
  Alert,
  AlertAction,
  AlertDescription,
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
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  HugeiconsIcon,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@allgo/ui';
import {
  ArrowRight01Icon,
  Cancel01Icon,
  Clock01Icon,
  Download01Icon,
  Location01Icon,
  PackageIcon,
  RefreshIcon,
  Store01Icon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

type OrderTab = 'ALL' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED';

function getStatusBadgeVariant(
  status: string,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  const s = String(status || '').toUpperCase();
  if (s === 'DELIVERED') return 'default';
  if (s === 'CANCELLED' || s === 'FAILED') return 'destructive';
  if (s === 'OUT_FOR_DELIVERY' || s === 'READY' || s === 'PREPARING' || s === 'MERCHANT_ACCEPTED') {
    return 'secondary';
  }
  return 'outline';
}

function formatStatusLabel(status: string): string {
  switch (String(status || 'PLACED').toUpperCase()) {
    case 'CART':
      return 'Awaiting Payment';
    case 'PLACED':
      return 'Order Placed';
    case 'MERCHANT_ACCEPTED':
      return 'Confirmed by Store';
    case 'PREPARING':
      return 'Preparing';
    case 'READY':
    case 'READY_FOR_PICKUP':
      return 'Ready for Pickup';
    case 'OUT_FOR_DELIVERY':
    case 'PICKED_UP':
      return 'Out for Delivery';
    case 'DELIVERED':
      return 'Delivered';
    case 'CANCELLED':
      return 'Cancelled';
    case 'FAILED':
      return 'Failed';
    default:
      return String(status || 'Placed')
        .replaceAll('_', ' ')
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

export default function CustomerOrdersPage() {
  const [user, setUser] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [tab, setTab] = useState<OrderTab>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await customerApi.getMe().catch(() => null);
      setUser(me);
      if (!me?.id) {
        setOrders([]);
        return;
      }
      const list = await customerApi.listOrders();
      setOrders(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load your orders right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const counts = useMemo(() => {
    let active = 0;
    let delivered = 0;
    let cancelled = 0;
    for (const o of orders) {
      const s = String(o.status || '').toUpperCase();
      if (s === 'DELIVERED') delivered += 1;
      else if (s === 'CANCELLED' || s === 'FAILED') cancelled += 1;
      else active += 1;
    }
    return { all: orders.length, active, delivered, cancelled };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (tab === 'ALL') return orders;
    return orders.filter((o) => {
      const s = String(o.status || '').toUpperCase();
      if (tab === 'DELIVERED') return s === 'DELIVERED';
      if (tab === 'CANCELLED') return s === 'CANCELLED' || s === 'FAILED';
      return s !== 'DELIVERED' && s !== 'CANCELLED' && s !== 'FAILED';
    });
  }, [orders, tab]);

  const handleQuickInvoice = async (orderId: string) => {
    try {
      const inv = await customerApi.getOrderInvoice(orderId);
      if (inv?.signedUrl) {
        window.open(inv.signedUrl, '_blank', 'noopener,noreferrer');
      } else {
        toast.add({
          title: 'Invoice ready',
          description: `Invoice ${inv?.invoiceNumber || ''} generated.`,
          type: 'success',
          timeout: 3500,
        });
      }
    } catch (err: any) {
      toast.add({
        title: 'Invoice unavailable',
        description: err?.message || 'Unable to generate invoice right now.',
        type: 'error',
        timeout: 4000,
      });
    }
  };

  return (
    <div className="bg-muted/25">
      <main className="mx-auto max-w-5xl space-y-5 sm:space-y-6 px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link href="/" />}>Storefront</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>My Orders</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <h1 className="text-2xl font-bold tracking-tight">My Orders</h1>
            <p className="text-sm text-muted-foreground">
              Track live deliveries, view handover PINs, and download GST invoices.
            </p>
          </div>
          {user && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => void loadOrders()}
            >
              <HugeiconsIcon icon={RefreshIcon} className="size-3.5" />
              <span>Refresh</span>
            </Button>
          )}
        </div>

        {user && orders.length > 0 && (
          <Tabs value={tab} onValueChange={(v) => setTab((v as OrderTab) || 'ALL')}>
            <TabsList className="h-auto w-full justify-start overflow-x-auto no-scrollbar sm:w-fit p-1">
              <TabsTrigger value="ALL" className="shrink-0 text-xs px-3 py-1.5">
                All ({counts.all})
              </TabsTrigger>
              <TabsTrigger value="ACTIVE" className="shrink-0 text-xs px-3 py-1.5">
                Active ({counts.active})
              </TabsTrigger>
              <TabsTrigger value="DELIVERED" className="shrink-0 text-xs px-3 py-1.5">
                Delivered ({counts.delivered})
              </TabsTrigger>
              <TabsTrigger value="CANCELLED" className="shrink-0 text-xs px-3 py-1.5">
                Cancelled ({counts.cancelled})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Could not load orders</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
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

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="p-5 space-y-2.5">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-4 w-1/2" />
              </Card>
            ))}
          </div>
        ) : !user ? (
          <Empty className="border bg-background py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={PackageIcon} />
              </EmptyMedia>
              <EmptyTitle>Sign in to view your orders</EmptyTitle>
              <EmptyDescription>
                Keep track of ongoing deliveries, past orders, and invoices in one place.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row justify-center gap-3">
              <Button nativeButton={false} render={<Link href="/login" />}>
                Sign In
              </Button>
              <Button nativeButton={false} variant="outline" render={<Link href="/signup" />}>
                Sign Up
              </Button>
            </EmptyContent>
          </Empty>
        ) : filteredOrders.length === 0 ? (
          <Empty className="border bg-background py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={PackageIcon} />
              </EmptyMedia>
              <EmptyTitle>
                {orders.length === 0 ? 'No orders yet' : `No ${tab.toLowerCase()} orders`}
              </EmptyTitle>
              <EmptyDescription>
                {orders.length === 0
                  ? 'Order fresh food or Quick Mart essentials to track your delivery live.'
                  : 'Try switching tabs above to view your other orders.'}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {orders.length === 0 ? (
                <Button nativeButton={false} render={<Link href="/" />}>
                  Browse Stores
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setTab('ALL')}>
                  Show All Orders
                </Button>
              )}
            </EmptyContent>
          </Empty>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((order) => {
              const orderNo =
                order.sub_order_number ||
                order.subOrderNumber ||
                order.orderNumber ||
                order.id?.slice(0, 8);
              const outletId = order.outlet_id || order.outlet?.id;
              const outletName = order.outlet_name || order.outlet?.name || 'AllGo Store';
              const outletAddress = order.outlet_address || order.outlet?.address;
              const itemsCount = Number(
                order.items_count ?? (Array.isArray(order.items) ? order.items.length : 0),
              );
              const itemsSummary =
                order.items_summary ||
                (Array.isArray(order.items) && order.items.length > 0
                  ? order.items
                      .map((it: any) => `${it.quantity || 1}× ${it.name || it.itemName}`)
                      .join(', ')
                  : '');
              const total = Number(
                order.total_payable_inr ?? order.pricing?.totalPayableInr ?? order.totalInr ?? 0,
              );
              const vertical = formatVerticalLabel(order.vertical_type || order.vertical);
              const createdAt = order.created_at || order.createdAt;
              const deliveryPin = order.delivery_pin || order.delivery?.deliveryPin;
              const paymentMethod = order.payment_method || order.payment?.method;
              const paymentStatus = order.payment_status || order.payment?.status;
              const deliveryStatus = order.delivery_status || order.delivery?.status;

              return (
                <Card key={order.id} className="transition-shadow hover:shadow-sm">
                  <CardContent className="flex flex-col gap-4 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-base">#{orderNo}</span>
                        <Badge variant={getStatusBadgeVariant(order.status)}>
                          {formatStatusLabel(order.status)}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {vertical}
                        </Badge>
                        {deliveryStatus && (
                          <Badge variant="outline" className="text-[10px]">
                            Delivery: {formatStatusLabel(deliveryStatus)}
                          </Badge>
                        )}
                        {deliveryPin &&
                          order.status !== 'DELIVERED' &&
                          order.status !== 'CANCELLED' && (
                            <Badge variant="secondary" className="text-[10px] font-semibold">
                              Delivery PIN: {deliveryPin}
                            </Badge>
                          )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <HugeiconsIcon icon={Store01Icon} className="size-3.5 text-primary" />
                          {outletName}
                        </span>
                        {outletAddress && (
                          <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                            <HugeiconsIcon icon={Location01Icon} className="size-3.5 shrink-0" />
                            <span className="truncate">{outletAddress}</span>
                          </span>
                        )}
                        {createdAt && (
                          <span className="inline-flex items-center gap-1">
                            <HugeiconsIcon icon={Clock01Icon} className="size-3.5" />
                            {new Date(createdAt).toLocaleString()}
                          </span>
                        )}
                        {paymentMethod && (
                          <span>
                            {paymentMethod}
                            {paymentStatus ? ` (${paymentStatus})` : ''}
                          </span>
                        )}
                      </div>

                      {itemsSummary && (
                        <p className="text-xs text-muted-foreground line-clamp-1">
                          <span className="font-medium text-foreground/80">
                            {itemsCount > 0
                              ? `${itemsCount} item${itemsCount === 1 ? '' : 's'}: `
                              : ''}
                          </span>
                          {itemsSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                      <div className="text-left sm:text-right">
                        <div className="text-xs text-muted-foreground">Total Payable</div>
                        <div className="text-base font-bold">₹{total.toFixed(2)}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {outletId && (
                          <Button
                            nativeButton={false}
                            size="sm"
                            variant="ghost"
                            className="gap-1.5 text-xs"
                            render={<Link href={storeHref(outletId)} />}
                          >
                            <HugeiconsIcon icon={Store01Icon} className="size-3.5" />
                            <span>Store</span>
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="gap-1.5 text-xs"
                          onClick={() => void handleQuickInvoice(order.id)}
                        >
                          <HugeiconsIcon icon={Download01Icon} className="size-3.5" />
                          <span>Invoice</span>
                        </Button>
                        <Button
                          nativeButton={false}
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          render={<Link href={`/orders/${encodeURIComponent(order.id)}`} />}
                        >
                          <span>Track &amp; Details</span>
                          <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
