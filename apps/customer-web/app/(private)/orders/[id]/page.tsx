'use client';

import { formatVerticalLabel } from '@/components/VegBadge';
import { customerApi } from '@/lib/api';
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
  Progress,
  RadioGroup,
  RadioGroupItem,
  Separator,
  Skeleton,
  toast,
} from '@allgo/ui';
import {
  Call02Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Download01Icon,
  Location01Icon,
  PackageIcon,
  RefreshIcon,
  Shield01Icon,
  Store01Icon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

const LIFECYCLE_STEPS = [
  { key: 'PLACED', label: 'Order Placed' },
  { key: 'MERCHANT_ACCEPTED', label: 'Confirmed' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY', label: 'Ready for Pickup', alt: 'READY_FOR_PICKUP' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', alt: 'PICKED_UP' },
  { key: 'DELIVERED', label: 'Delivered' },
];

const CANCEL_REASONS = [
  'Changed my mind',
  'Ordered by mistake',
  'Delivery ETA is too long',
  'Want to modify items or address',
];

function formatOrderStatus(status: string): string {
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

function formatPaymentStatus(status?: string): string {
  switch (String(status || 'PENDING').toUpperCase()) {
    case 'CAPTURED':
      return 'Paid';
    case 'AUTHORIZED':
      return 'Pay on Delivery';
    case 'REFUNDED':
      return 'Refunded';
    case 'FAILED':
      return 'Payment Failed';
    default:
      return 'Payment Pending';
  }
}

function getStepIndex(status: string): number {
  const s = String(status || '').toUpperCase();
  if (s === 'CART') return 0;
  return LIFECYCLE_STEPS.findIndex((st) => st.key === s || st.alt === s);
}

export default function CustomerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; isError?: boolean } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Changed my mind');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const data = await customerApi.getOrderDetail(orderId);
      setOrder(data);
    } catch (err: any) {
      setMsg({ text: err?.message || 'Unable to load order details.', isError: true });
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    void loadOrder();
    const timer = setInterval(() => {
      void loadOrder();
    }, 10000);
    return () => clearInterval(timer);
  }, [orderId, loadOrder]);

  const handleInvoice = async () => {
    setMsg(null);
    try {
      const inv = await customerApi.getOrderInvoice(orderId);
      if (inv?.signedUrl) {
        window.open(inv.signedUrl, '_blank', 'noopener,noreferrer');
        toast.add({
          title: 'GST Invoice opened',
          description: 'Your invoice opened in a new tab.',
          type: 'success',
          timeout: 3000,
        });
      } else {
        const text = `Invoice ${inv?.invoiceNumber || ''} generated.`;
        setMsg({ text });
        toast.add({ title: 'Invoice ready', description: text, type: 'success', timeout: 3000 });
      }
    } catch (err: any) {
      const text = err?.message || 'Unable to generate invoice right now.';
      setMsg({ text, isError: true });
      toast.add({ title: 'Invoice error', description: text, type: 'error', timeout: 4000 });
    }
  };

  const handleCancel = async () => {
    setCancelling(true);
    setCancelError(null);
    setMsg(null);
    try {
      await customerApi.cancelOrder(orderId, cancelReason.trim() || 'Cancelled by customer');
      setCancelOpen(false);
      await loadOrder();
      setMsg({ text: 'Your order has been cancelled.' });
      toast.add({
        title: 'Order cancelled',
        description: 'Your order has been cancelled successfully.',
        type: 'info',
        timeout: 3500,
      });
    } catch (err: any) {
      const text = err?.message || 'Unable to cancel this order.';
      setCancelError(text);
      toast.add({ title: 'Cancellation failed', description: text, type: 'error', timeout: 4000 });
    } finally {
      setCancelling(false);
    }
  };

  const status = String(order?.status || '').toUpperCase();
  const isCancelled = status === 'CANCELLED' || status === 'FAILED';
  const currentStepIdx = getStepIndex(status);
  const progressPct =
    currentStepIdx >= 0 ? Math.round(((currentStepIdx + 1) / LIFECYCLE_STEPS.length) * 100) : 15;
  const canCancel = status === 'PLACED' || status === 'MERCHANT_ACCEPTED' || status === 'CART';

  const pricing = order?.pricing || {};
  const addressSnapshot = order?.delivery?.addressSnapshot;
  const formattedAddress =
    typeof addressSnapshot === 'string'
      ? addressSnapshot
      : addressSnapshot
        ? [
            addressSnapshot.addressLine1 || addressSnapshot.address_line1,
            addressSnapshot.addressLine2 || addressSnapshot.address_line2,
            addressSnapshot.city,
            addressSnapshot.postalCode || addressSnapshot.postal_code,
          ]
            .filter(Boolean)
            .join(', ')
        : 'Saved Delivery Address';

  const displayOrderNumber = order?.orderNumber || order?.subOrderNumber || order?.id?.slice(0, 8);

  return (
    <div className="bg-muted/25">
      <main className="mx-auto max-w-4xl space-y-5 sm:space-y-6 px-3 py-4 sm:px-6 sm:py-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/" />}>Storefront</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/orders" />}>My Orders</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="truncate max-w-[160px] sm:max-w-none">
                #{displayOrderNumber || 'Order Details'}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        {loading && !order ? (
          <Card className="p-6 space-y-4">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </Card>
        ) : !order ? (
          <Empty className="border bg-background py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={PackageIcon} />
              </EmptyMedia>
              <EmptyTitle>Order not found</EmptyTitle>
              <EmptyDescription>
                Please ensure you are signed in with the account that placed this order.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button nativeButton={false} variant="outline" render={<Link href="/orders" />}>
                View My Orders
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            {/* Order Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-background p-4 sm:p-5">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                    Order #{displayOrderNumber}
                  </h1>
                  <Badge variant={isCancelled ? 'destructive' : 'default'}>
                    {formatOrderStatus(status)}
                  </Badge>
                  {order.vertical && (
                    <Badge variant="outline">{formatVerticalLabel(order.vertical)}</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {order.outlet?.name || 'AllGo Partner Outlet'}
                  {order.createdAt
                    ? ` • Placed on ${new Date(order.createdAt).toLocaleString()}`
                    : ''}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => void loadOrder()}
              >
                <HugeiconsIcon icon={RefreshIcon} className="size-3.5" />
                <span>Refresh</span>
              </Button>
            </div>

            {msg && (
              <Alert variant={msg.isError ? 'destructive' : 'default'}>
                <AlertDescription>{msg.text}</AlertDescription>
                <AlertAction>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Dismiss notice"
                    onClick={() => setMsg(null)}
                  >
                    <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
                  </Button>
                </AlertAction>
              </Alert>
            )}

            {/* Delivery Handover PIN Banner */}
            {order.delivery?.deliveryPin && !isCancelled && status !== 'DELIVERED' && (
              <Alert className="border-amber-500/40 bg-amber-500/10">
                <HugeiconsIcon icon={Shield01Icon} className="size-5 text-amber-700" />
                <AlertTitle className="text-amber-900 dark:text-amber-200 font-bold">
                  Delivery Handover PIN: {order.delivery.deliveryPin}
                </AlertTitle>
                <AlertDescription className="text-xs text-amber-800/90 dark:text-amber-300/90">
                  Share this 4-digit PIN with your delivery partner when receiving your order.
                </AlertDescription>
              </Alert>
            )}

            {/* Live Progress Stepper */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Live Order Progress</CardTitle>
                <CardDescription>
                  {isCancelled
                    ? 'This order was cancelled.'
                    : 'Auto-refreshes every 10 seconds as your order moves.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {isCancelled ? (
                  <Alert variant="destructive">
                    <AlertDescription>Status: {formatOrderStatus(status)}</AlertDescription>
                  </Alert>
                ) : (
                  <>
                    <Progress value={progressPct} className="w-full" />
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
                      {LIFECYCLE_STEPS.map((step, idx) => {
                        const reached = currentStepIdx >= idx;
                        const current = currentStepIdx === idx;
                        return (
                          <div
                            key={step.key}
                            className={`flex flex-col items-center justify-center rounded-xl border p-3 text-center transition-colors ${
                              current
                                ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary'
                                : reached
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                                  : 'border-border text-muted-foreground'
                            }`}
                          >
                            <HugeiconsIcon
                              icon={CheckmarkCircle02Icon}
                              className={`size-4 mb-1 ${reached ? 'opacity-100' : 'opacity-30'}`}
                            />
                            <span className="text-[11px] font-semibold leading-tight">
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-2">
              {/* Store & Delivery Partner Info */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Delivery &amp; Store Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="flex items-start gap-3">
                    <HugeiconsIcon
                      icon={Store01Icon}
                      className="mt-0.5 size-4 text-primary shrink-0"
                    />
                    <div>
                      <div className="font-semibold">{order.outlet?.name || 'AllGo Partner'}</div>
                      {order.outlet?.address && (
                        <p className="text-xs text-muted-foreground">{order.outlet.address}</p>
                      )}
                      {order.outlet?.phone && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Store Phone: {order.outlet.phone}
                        </p>
                      )}
                    </div>
                  </div>

                  <Separator />

                  <div className="flex items-start gap-3">
                    <HugeiconsIcon
                      icon={Location01Icon}
                      className="mt-0.5 size-4 text-primary shrink-0"
                    />
                    <div>
                      <div className="font-semibold">Delivering To</div>
                      <p className="text-xs text-muted-foreground">{formattedAddress}</p>
                      {order.delivery?.instructions && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Note: {order.delivery.instructions}
                        </p>
                      )}
                    </div>
                  </div>

                  {order.delivery?.partner && (
                    <>
                      <Separator />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs text-muted-foreground">Delivery Partner</div>
                          <div className="font-semibold">{order.delivery.partner.name}</div>
                        </div>
                        {order.delivery.partner.phone && (
                          <Button
                            nativeButton={false}
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            render={<a href={`tel:${order.delivery.partner.phone}`} />}
                          >
                            <HugeiconsIcon icon={Call02Icon} className="size-3.5" />
                            <span>{order.delivery.partner.phone}</span>
                          </Button>
                        )}
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Itemized Bill */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Items &amp; Receipt</CardTitle>
                  <CardDescription>
                    Payment: {order.payment?.method || 'COD'} •{' '}
                    {formatPaymentStatus(order.payment?.status)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="space-y-2">
                    {(order.items || []).map((item: any, idx: number) => (
                      <div key={item.id || idx} className="flex justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-medium">
                            {item.quantity || 1}× {item.name || item.itemName}
                          </span>
                          {Array.isArray(item.customizations) && item.customizations.length > 0 && (
                            <p className="text-[11px] text-muted-foreground">
                              {item.customizations
                                .map((c: any) => c.optionName || c.option_name_snapshot)
                                .join(', ')}
                            </p>
                          )}
                        </div>
                        <span className="font-medium shrink-0">
                          ₹
                          {Number(
                            item.totalPriceInr ?? item.totalInr ?? item.unitPriceInr ?? 0,
                          ).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <Separator />

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Items Subtotal</span>
                      <span>₹{Number(pricing.itemsTotalInr ?? 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Packaging Fee</span>
                      <span>₹{Number(pricing.packagingFeeInr ?? 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Delivery Fee</span>
                      <span>₹{Number(pricing.deliveryFeeInr ?? 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Platform Fee</span>
                      <span>₹{Number(pricing.platformFeeInr ?? 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">GST &amp; Taxes</span>
                      <span>₹{Number(pricing.taxTotalInr ?? 0).toFixed(2)}</span>
                    </div>
                    {Number(pricing.discountInr ?? 0) > 0 && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                        <span>Discount</span>
                        <span>-₹{Number(pricing.discountInr).toFixed(2)}</span>
                      </div>
                    )}
                  </div>

                  <Separator />

                  <div className="flex justify-between font-bold text-base">
                    <span>Total Paid</span>
                    <span>
                      ₹{Number(pricing.totalPayableInr ?? order.totalInr ?? 0).toFixed(2)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={handleInvoice}>
                      <HugeiconsIcon icon={Download01Icon} className="size-3.5" />
                      <span>Download GST Invoice</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => typeof window !== 'undefined' && window.print()}
                    >
                      Print Receipt
                    </Button>
                    {canCancel && (
                      <Button variant="destructive" size="sm" onClick={() => setCancelOpen(true)}>
                        Cancel Order
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </main>

      <AlertDialog
        open={cancelOpen}
        onOpenChange={(open) => {
          setCancelOpen(open);
          if (!open) setCancelError(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this order?</AlertDialogTitle>
            <AlertDialogDescription>
              Please let us know why you’re cancelling so we can improve your experience.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3">
            {cancelError && (
              <Alert variant="destructive">
                <AlertDescription className="text-xs">{cancelError}</AlertDescription>
              </Alert>
            )}
            <RadioGroup
              value={CANCEL_REASONS.includes(cancelReason) ? cancelReason : 'custom'}
              onValueChange={(val) => {
                if (val && val !== 'custom') setCancelReason(val);
              }}
              className="gap-2"
            >
              {CANCEL_REASONS.map((reason) => (
                <label
                  key={reason}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs hover:bg-muted/40"
                >
                  <RadioGroupItem value={reason} />
                  <span>{reason}</span>
                </label>
              ))}
            </RadioGroup>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Additional details</Label>
              <Input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation"
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setCancelOpen(false)}>Keep Order</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={cancelling} onClick={handleCancel}>
              {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
