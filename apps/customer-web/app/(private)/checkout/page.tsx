'use client';

import { DbMediaImage } from '@/components/DbMediaImage';
import { VegIndicator } from '@/components/VegBadge';
import { customerApi } from '@/lib/api';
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
  AlertDialogTrigger,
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
  Field,
  FieldError,
  HugeiconsIcon,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
  Separator,
  Skeleton,
  Spinner,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast,
} from '@allgo/ui';
import {
  Add01Icon,
  Cancel01Icon,
  Cash01Icon,
  CheckmarkCircle02Icon,
  CreditCardIcon,
  Delete02Icon,
  InformationCircleIcon,
  Location01Icon,
  Navigation03Icon,
  Remove01Icon,
  ShoppingCart01Icon,
  Ticket01Icon,
  Wallet01Icon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

const DELIVERY_CHIPS = ['Leave at door', 'Don’t ring doorbell', 'Call on arrival', 'No cutlery'];

const PAYMENT_OPTIONS = [
  {
    id: 'COD',
    label: 'Cash / UPI on Delivery',
    subtitle: 'Instant confirmation — pay cash or scan UPI at doorstep',
    icon: Cash01Icon,
  },
  {
    id: 'WALLET',
    label: 'AllGo Wallet',
    subtitle: 'Instant 1-tap wallet pay',
    icon: Wallet01Icon,
  },
  {
    id: 'UPI',
    label: 'Online UPI',
    subtitle: 'GPay, PhonePe, Paytm via Razorpay',
    icon: Wallet01Icon,
  },
  {
    id: 'CARD',
    label: 'Credit / Debit Card',
    subtitle: 'Visa, Mastercard, RuPay via Razorpay',
    icon: CreditCardIcon,
  },
] as const;

export default function CustomerCheckoutPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [cart, setCart] = useState<any>(null);
  const [estimate, setEstimate] = useState<any>(null);
  const [promotions, setPromotions] = useState<any[]>([]);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'WALLET' | 'COD'>('COD');
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState<{
    orderId: string;
    orderNumber?: string;
    gatewayOrderId?: string;
    amountInr: number;
    method: string;
  } | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCode, setAppliedCode] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [instructions, setInstructions] = useState('');

  const [loading, setLoading] = useState(true);
  const [estimating, setEstimating] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [clearingCart, setClearingCart] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add address modal state
  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrRecipientPhone, setAddrRecipientPhone] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrLine2, setAddrLine2] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPin, setAddrPin] = useState('');
  const [addrLat, setAddrLat] = useState(13.0827);
  const [addrLng, setAddrLng] = useState(80.2707);
  const [savingAddr, setSavingAddr] = useState(false);
  const [capturingGps, setCapturingGps] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);
  const [addrFieldErrors, setAddrFieldErrors] = useState<
    Partial<Record<'recipientPhone' | 'line1' | 'pin', string>>
  >({});

  const idempotencyKeyRef = useRef(`web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  const refreshEstimate = useCallback(async (addressId?: string, coupon?: string) => {
    setEstimating(true);
    setCouponError(null);
    try {
      const est = await customerApi.getCheckoutEstimate({
        deliveryAddressId: addressId || undefined,
        couponCode: coupon?.trim() || undefined,
      });
      setEstimate(est);
      if (coupon?.trim()) {
        const applied = est?.pricing?.appliedCoupon?.code || coupon.trim().toUpperCase();
        setAppliedCode(applied);
        toast.add({
          title: 'Coupon applied',
          description: `${applied} applied to your order.`,
          type: 'success',
          timeout: 3000,
        });
      } else {
        setAppliedCode(est?.pricing?.appliedCoupon?.code || '');
      }
    } catch (err: any) {
      if (coupon?.trim()) {
        setCouponError(err?.message || 'Promo code could not be applied.');
      }
    } finally {
      setEstimating(false);
    }
  }, []);

  const loadCheckout = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await customerApi.getMe().catch(() => null);
      setUser(me);
      if (!me?.id) {
        setCart(null);
        setAddresses([]);
        setEstimate(null);
        return;
      }

      const [cartData, addrList, promos] = await Promise.all([
        customerApi.getCart().catch(() => null),
        customerApi.listAddresses().catch(() => []),
        customerApi.getEligiblePromotions().catch(() => []),
      ]);
      setCart(cartData);
      const addrArr = Array.isArray(addrList) ? addrList : [];
      setAddresses(addrArr);
      setPromotions(Array.isArray(promos) ? promos : []);

      let activeAddrId = '';
      if (addrArr.length > 0) {
        const def = addrArr.find((a) => a.isDefault || a.is_default) || addrArr[0];
        activeAddrId = def.id;
        setSelectedAddressId(def.id);
      }

      if (cartData?.items?.length > 0) {
        await refreshEstimate(activeAddrId, '');
      } else {
        setEstimate(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load your cart right now.');
    } finally {
      setLoading(false);
    }
  }, [refreshEstimate]);

  useEffect(() => {
    void loadCheckout();
  }, [loadCheckout]);

  const handleQuantity = async (cartItemId: string, qty: number) => {
    setError(null);
    try {
      const updated =
        qty <= 0
          ? await customerApi.removeCartItem(cartItemId)
          : await customerApi.updateCartItem(cartItemId, qty);
      setCart(updated);
      idempotencyKeyRef.current = `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      if (updated?.items?.length > 0) {
        await refreshEstimate(selectedAddressId, appliedCode || couponCode);
      } else {
        setEstimate(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to update item quantity.');
    }
  };

  const handleClearCart = async () => {
    setClearingCart(true);
    try {
      await customerApi.clearCart();
      setCart({ items: [] });
      setEstimate(null);
      setClearDialogOpen(false);
      toast.add({
        title: 'Cart cleared',
        description: 'Your cart is now empty.',
        type: 'info',
        timeout: 3000,
      });
    } catch (err: any) {
      const msg = err?.message || 'Unable to clear cart.';
      setClearDialogOpen(false);
      setError(msg);
      toast.add({ title: 'Error', description: msg, type: 'error', timeout: 4000 });
    } finally {
      setClearingCart(false);
    }
  };

  const handleSelectAddress = async (addrId: string) => {
    setSelectedAddressId(addrId);
    if (cart?.items?.length > 0) {
      await refreshEstimate(addrId, appliedCode || couponCode);
    }
  };

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setAddrError('GPS location is not supported by your browser.');
      return;
    }
    setCapturingGps(true);
    setAddrError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setAddrLat(lat);
          setAddrLng(lng);

          const geo = await customerApi.reverseGeocode(lat, lng).catch(() => null);
          if (geo?.formattedAddress) {
            setAddrLine2(geo.formattedAddress);
            const pinMatch = geo.formattedAddress.match(/\b([1-9]\d{5})\b/);
            if (pinMatch) setAddrPin(pinMatch[1]);
          }

          // Autofill structured city/state/pincode when available
          try {
            const resp = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`,
            );
            if (resp.ok) {
              const data = await resp.json();
              const addr = data?.address || {};
              if (addr.postcode && /^[1-9]\d{5}$/.test(String(addr.postcode).trim())) {
                setAddrPin(String(addr.postcode).trim());
              }
              const detectedCity = addr.city || addr.town || addr.village || addr.county || '';
              if (detectedCity) setAddrCity(detectedCity);
              if (addr.state) setAddrState(addr.state);
              const area = [addr.suburb, addr.neighbourhood, addr.road].filter(Boolean).join(', ');
              if (area) setAddrLine2(area);
            }
          } catch {
            // Optional OSM enrichment
          }

          toast.add({
            title: 'Location detected',
            description: 'GPS coordinates and address details captured.',
            type: 'success',
            timeout: 3000,
          });
        } finally {
          setCapturingGps(false);
        }
      },
      () => {
        setCapturingGps(false);
        setAddrError('Unable to access your GPS location. Please enter your address manually.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError(null);
    const nextFieldErrors: Partial<Record<'recipientPhone' | 'line1' | 'pin', string>> = {};
    const cleanedPin = addrPin.trim();
    if (!/^[1-9]\d{5}$/.test(cleanedPin)) {
      nextFieldErrors.pin = 'Enter a valid 6-digit Indian pincode.';
    }
    if (!addrLine1.trim()) {
      nextFieldErrors.line1 = 'Enter your Flat, House no., or Building.';
    }
    const phoneRaw = (addrRecipientPhone.trim() || user?.phone || '').replace(/[\s\-()]/g, '');
    const normalizedPhone = /^[6-9]\d{9}$/.test(phoneRaw)
      ? `+91${phoneRaw}`
      : /^91[6-9]\d{9}$/.test(phoneRaw)
        ? `+${phoneRaw}`
        : /^\+91[6-9]\d{9}$/.test(phoneRaw)
          ? phoneRaw
          : '';
    if (!normalizedPhone && !user?.phone) {
      nextFieldErrors.recipientPhone = 'Enter a valid 10-digit Indian mobile number.';
    } else if (!normalizedPhone) {
      setAddrError('Please enter a valid 10-digit Indian mobile number for delivery updates.');
      return;
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setAddrFieldErrors(nextFieldErrors);
      return;
    }
    setAddrFieldErrors({});
    const phoneToSave = normalizedPhone;
    setSavingAddr(true);
    setError(null);
    try {
      const created = await customerApi.createAddress({
        label: addrLabel,
        recipientName: user?.fullName || 'AllGo Customer',
        recipientPhone: phoneToSave,
        addressLine1: addrLine1.trim(),
        addressLine2: addrLine2.trim() || undefined,
        city: addrCity.trim() || undefined,
        state: addrState.trim() || undefined,
        postalCode: cleanedPin,
        latitude: addrLat,
        longitude: addrLng,
        isDefault: addresses.length === 0,
      });
      const refreshed = await customerApi.listAddresses().catch(() => []);
      setAddresses(Array.isArray(refreshed) ? refreshed : []);
      const newId = created?.id || refreshed?.[0]?.id;
      if (newId) {
        setSelectedAddressId(newId);
        if (cart?.items?.length > 0) {
          await refreshEstimate(newId, appliedCode || couponCode);
        }
      }
      setAddrLine1('');
      setAddrLine2('');
      setAddrCity('');
      setAddrState('');
      setAddrPin('');
      setAddrRecipientPhone('');
      setAddrModalOpen(false);
      toast.add({
        title: 'Address saved',
        description: 'Selected as your delivery address for this order.',
        type: 'success',
        timeout: 3000,
      });
    } catch (err: any) {
      setAddrError(err?.message || 'Unable to save address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      setError('Please select or add a delivery address before placing your order.');
      return;
    }
    setPlacing(true);
    setError(null);
    try {
      const res = await customerApi.placeOrder({
        deliveryAddressId: selectedAddressId,
        paymentMethod,
        couponCode: (appliedCode || couponCode).trim() || undefined,
        deliveryInstructions: instructions.trim() || undefined,
        idempotencyKey: idempotencyKeyRef.current,
      });
      const orderId = res?.subOrderId || res?.subOrders?.[0]?.subOrderId || res?.id;
      if (res?.payment?.requiresAction && orderId) {
        toast.add({
          title: 'Order created!',
          description: 'Complete your payment to confirm the order.',
          type: 'info',
          timeout: 3500,
        });
        setPendingPaymentOrder({
          orderId,
          orderNumber: res?.subOrderNumber || res?.orderNumber,
          gatewayOrderId: res?.payment?.gatewayOrderId,
          amountInr: Number(res?.payment?.amountInr ?? finalTotal),
          method: paymentMethod,
        });
        return;
      }
      toast.add({
        title: 'Order placed!',
        description: 'Redirecting to live order tracking...',
        type: 'success',
        timeout: 3000,
      });
      router.push(orderId ? `/orders/${encodeURIComponent(orderId)}` : '/orders');
    } catch (err: any) {
      setError(err?.message || 'Unable to place order. Please review your details.');
      idempotencyKeyRef.current = `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    } finally {
      setPlacing(false);
    }
  };

  const items = Array.isArray(cart?.items) ? cart.items : [];
  const pricing = estimate?.pricing || cart?.pricing || null;
  const itemsSubtotal = Number(pricing?.itemsSubtotalInr ?? 0);
  const packagingFee = Number(pricing?.packagingFeeInr ?? 0);
  const deliveryFee = Number(pricing?.deliveryFeeInr ?? 0);
  const platformFee = Number(pricing?.platformFeeInr ?? 0);
  const gstAmount = Number(pricing?.gstAmountInr ?? 0);
  const discountAmount = Number(pricing?.discountAmountInr ?? 0);
  const finalTotal = Number(pricing?.finalPayableAmountInr ?? 0);

  return (
    <div className="bg-muted/25">
      <main className="mx-auto max-w-6xl space-y-5 sm:space-y-6 px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link href="/" />}>Storefront</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>Cart &amp; Checkout</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <h1 className="text-2xl font-bold tracking-tight">Cart &amp; Checkout</h1>
          </div>

          {items.length > 0 && (
            <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
              <AlertDialogTrigger
                render={
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-destructive hover:text-destructive"
                  />
                }
              >
                <HugeiconsIcon icon={Delete02Icon} className="size-4" />
                <span>Clear Cart</span>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear your cart?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will remove all items from your active cart so you can start fresh.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep Items</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    disabled={clearingCart}
                    onClick={() => void handleClearCart()}
                  >
                    {clearingCart ? 'Clearing...' : 'Clear Cart'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Checkout issue</AlertTitle>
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
          <div className="grid gap-6 md:grid-cols-3">
            <Card className="md:col-span-2 p-6 space-y-4">
              <Skeleton className="h-6 w-1/3" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </Card>
            <Card className="p-6 space-y-4">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-32 w-full" />
            </Card>
          </div>
        ) : !user ? (
          <Empty className="border bg-background py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={ShoppingCart01Icon} />
              </EmptyMedia>
              <EmptyTitle>Sign in to view your cart</EmptyTitle>
              <EmptyDescription>
                Your cart items, saved delivery addresses, and exclusive promo codes are synced to
                your AllGo account.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row justify-center gap-3">
              <Button nativeButton={false} render={<Link href="/login" />}>
                Sign In
              </Button>
              <Button nativeButton={false} variant="outline" render={<Link href="/signup" />}>
                Create Account
              </Button>
            </EmptyContent>
          </Empty>
        ) : items.length === 0 ? (
          <Empty className="border bg-background py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={ShoppingCart01Icon} />
              </EmptyMedia>
              <EmptyTitle>Your cart is empty</EmptyTitle>
              <EmptyDescription>
                Explore nearby restaurants, Quick Mart groceries, and home kitchens to add items.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button nativeButton={false} render={<Link href="/" />}>
                Browse Stores
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Left Column: Items & Delivery Address */}
            <div className="space-y-5 lg:col-span-2">
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                  <div>
                    <CardTitle className="text-base">
                      Order Items ({cart?.totalItemsCount || items.length})
                    </CardTitle>
                    <CardDescription>
                      From{' '}
                      <Link
                        href={cart?.outlet?.id ? storeHref(cart.outlet.id) : '/'}
                        className="font-medium text-primary hover:underline"
                      >
                        {cart?.outlet?.name || items[0]?.outletName || 'Selected Store'}
                      </Link>
                    </CardDescription>
                  </div>
                  {cart?.outlet?.id && (
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={<Link href={storeHref(cart.outlet.id)} />}
                    >
                      + Add More
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="divide-y divide-border">
                  {items.map((item: any) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3">
                        <div className="size-16 shrink-0 overflow-hidden rounded-lg border bg-muted/30">
                          <DbMediaImage src={item.imageUrl} alt={item.name || 'Item'} />
                        </div>
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <VegIndicator isVeg={item.isVeg} />
                            <span className="font-semibold text-sm">{item.name}</span>
                          </div>
                          {item.variantName && (
                            <p className="text-xs text-muted-foreground">
                              Variant: {item.variantName}
                            </p>
                          )}
                          {Array.isArray(item.selectedOptions) &&
                            item.selectedOptions.length > 0 && (
                              <p className="text-xs text-muted-foreground">
                                Add-ons:{' '}
                                {item.selectedOptions.map((o: any) => o.optionName).join(', ')}
                              </p>
                            )}
                          <div className="text-xs font-medium text-muted-foreground">
                            ₹{Number(item.unitPriceInr || 0).toFixed(0)} each
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <div className="flex items-center gap-1 rounded-lg border p-0.5">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label="Decrease"
                            onClick={() => void handleQuantity(item.id, item.quantity - 1)}
                          >
                            <HugeiconsIcon icon={Remove01Icon} className="size-3.5" />
                          </Button>
                          <span className="w-6 text-center text-xs font-bold">{item.quantity}</span>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label="Increase"
                            onClick={() => void handleQuantity(item.id, item.quantity + 1)}
                          >
                            <HugeiconsIcon icon={Add01Icon} className="size-3.5" />
                          </Button>
                        </div>
                        <div className="w-16 text-right text-sm font-bold">
                          ₹
                          {Number(
                            item.totalPriceInr || Number(item.unitPriceInr || 0) * item.quantity,
                          ).toFixed(0)}
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Delivery Address with RadioGroup */}
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                  <div>
                    <CardTitle className="text-base">Delivery Address</CardTitle>
                    <CardDescription>Choose where you want this order delivered.</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setAddrModalOpen(true)}>
                    + New Address
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                  {addresses.length === 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed p-4">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <HugeiconsIcon icon={Location01Icon} className="size-4 text-primary" />
                        <span>
                          Add a delivery address to calculate delivery fee &amp; checkout.
                        </span>
                      </div>
                      <Button size="sm" onClick={() => setAddrModalOpen(true)}>
                        Add Address
                      </Button>
                    </div>
                  ) : (
                    <RadioGroup
                      value={selectedAddressId}
                      onValueChange={(val) => {
                        if (val) void handleSelectAddress(val);
                      }}
                      className="grid gap-2.5 sm:grid-cols-2"
                    >
                      {addresses.map((addr) => {
                        const selected = selectedAddressId === addr.id;
                        return (
                          <label
                            key={addr.id}
                            className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 text-left text-sm transition-all ${
                              selected
                                ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                : 'border-border hover:bg-muted/40'
                            }`}
                          >
                            <RadioGroupItem value={addr.id} className="mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold">{addr.label || 'Address'}</span>
                                <div className="flex items-center gap-1.5">
                                  {(addr.isDefault || addr.is_default) && (
                                    <Badge variant="secondary" className="text-[10px]">
                                      Default
                                    </Badge>
                                  )}
                                  {selected && (
                                    <HugeiconsIcon
                                      icon={CheckmarkCircle02Icon}
                                      className="size-4 text-primary"
                                    />
                                  )}
                                </div>
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                                {addr.addressLine1 || addr.address_line1}
                                {addr.addressLine2 || addr.address_line2
                                  ? `, ${addr.addressLine2 || addr.address_line2}`
                                  : ''}
                                {addr.city ? `, ${addr.city}` : ''}{' '}
                                {addr.postalCode || addr.postal_code || ''}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </RadioGroup>
                  )}

                  <div className="space-y-2 pt-1">
                    <Label className="text-xs text-muted-foreground">
                      Delivery Instructions (optional)
                    </Label>
                    <Input
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="e.g. Ring bell twice, leave with security..."
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {DELIVERY_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            setInstructions((prev) =>
                              prev ? (prev.includes(chip) ? prev : `${prev}, ${chip}`) : chip,
                            )
                          }
                          className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] hover:bg-muted transition-colors"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column: Offers, Bill Breakdown, Payment */}
            <div className="space-y-5">
              {/* Promo Codes */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <HugeiconsIcon icon={Ticket01Icon} className="size-4 text-primary" />
                    <span>Offers &amp; Coupons</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex gap-2">
                    <Input
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="Enter promo code"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={estimating}
                      onClick={() => void refreshEstimate(selectedAddressId, couponCode)}
                    >
                      Apply
                    </Button>
                  </div>

                  {couponError && <p className="text-xs text-destructive">{couponError}</p>}

                  {pricing?.appliedCoupon && (
                    <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                        {pricing.appliedCoupon.code} applied (-₹
                        {Number(pricing.appliedCoupon.discountInr || discountAmount).toFixed(0)})
                      </span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setCouponCode('');
                          setAppliedCode('');
                          void refreshEstimate(selectedAddressId, '');
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  {promotions.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Available for this order:
                      </p>
                      {promotions.slice(0, 3).map((promo: any) => {
                        const eligible = promo.isEligible !== false;
                        return (
                          <div
                            key={promo.id || promo.code}
                            className={`flex items-center justify-between gap-2 rounded-lg border border-dashed px-2.5 py-2 text-xs ${
                              eligible ? '' : 'opacity-70 bg-muted/20'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold">{promo.code}</div>
                              {promo.title && (
                                <div className="text-[11px] text-muted-foreground truncate">
                                  {promo.title}
                                </div>
                              )}
                              {!eligible && promo.reason && (
                                <div className="text-[10px] text-amber-700 dark:text-amber-300">
                                  {promo.reason}
                                </div>
                              )}
                            </div>
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={!eligible || estimating}
                              onClick={() => {
                                setCouponCode(promo.code);
                                void refreshEstimate(selectedAddressId, promo.code);
                              }}
                            >
                              {eligible ? 'Apply' : 'Locked'}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Bill & Payment */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Bill Details &amp; Payment</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Items Subtotal</span>
                      <span>₹{itemsSubtotal.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Packaging Fee</span>
                      <span>₹{packagingFee.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Delivery Fee
                        {pricing?.distanceKm
                          ? ` (${Number(pricing.distanceKm).toFixed(1)} km)`
                          : ''}
                      </span>
                      <span>₹{deliveryFee.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <span>Platform Fee</span>
                        <Tooltip>
                          <TooltipTrigger render={<span className="cursor-help" />}>
                            <HugeiconsIcon icon={InformationCircleIcon} className="size-3.5" />
                          </TooltipTrigger>
                          <TooltipContent>
                            Supports 24×7 live tracking &amp; secure payment infrastructure
                          </TooltipContent>
                        </Tooltip>
                      </span>
                      <span>₹{platformFee.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">GST &amp; Taxes</span>
                      <span>₹{gstAmount.toFixed(2)}</span>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
                        <span>Coupon Discount</span>
                        <span>-₹{discountAmount.toFixed(2)}</span>
                      </div>
                    )}
                    {pricing?.zoneInfo?.isSurgeActive && (
                      <div className="rounded-md bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-300">
                        High-demand surge ({pricing.zoneInfo.surgeMultiplier}x) active in{' '}
                        {pricing.zoneInfo.zoneName || 'your area'}.
                      </div>
                    )}
                    <Separator />
                    <div className="flex justify-between font-bold text-base">
                      <span>To Pay</span>
                      <span className="inline-flex items-center gap-1.5">
                        {estimating && <Spinner className="size-3.5" />}
                        {estimating ? 'Calculating...' : `₹${finalTotal.toFixed(2)}`}
                      </span>
                    </div>
                  </div>

                  <Separator />

                  <div className="space-y-2">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Payment Method
                    </Label>
                    <RadioGroup
                      value={paymentMethod}
                      onValueChange={(val) =>
                        setPaymentMethod((val as 'UPI' | 'CARD' | 'WALLET' | 'COD') || 'COD')
                      }
                      className="gap-2"
                    >
                      {PAYMENT_OPTIONS.map((opt) => {
                        const active = paymentMethod === opt.id;
                        return (
                          <label
                            key={opt.id}
                            className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                              active
                                ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                : 'border-border hover:bg-muted/40'
                            }`}
                          >
                            <RadioGroupItem value={opt.id} />
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                              <HugeiconsIcon icon={opt.icon} className="size-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold">{opt.label}</div>
                              <div className="text-[11px] text-muted-foreground truncate">
                                {opt.subtitle}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </RadioGroup>
                  </div>

                  <Button
                    className="w-full gap-2"
                    size="lg"
                    disabled={placing || estimating || !selectedAddressId}
                    onClick={handlePlaceOrder}
                  >
                    {placing && <Spinner />}
                    <span>
                      {placing
                        ? 'Placing Your Order...'
                        : `Place Order • ₹${finalTotal.toFixed(0)}`}
                    </span>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>

      {/* Inline Add Delivery Address Dialog with GPS loading, error, and autofill */}
      <Dialog open={addrModalOpen} onOpenChange={setAddrModalOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Delivery Address</DialogTitle>
            <DialogDescription>
              Save a new address to deliver this order and future orders.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddAddress} noValidate className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {['Home', 'Work', 'Other'].map((lbl) => (
                  <Button
                    key={lbl}
                    type="button"
                    size="sm"
                    variant={addrLabel === lbl ? 'default' : 'outline'}
                    onClick={() => setAddrLabel(lbl)}
                  >
                    {lbl}
                  </Button>
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={capturingGps || savingAddr}
                onClick={handleCaptureGps}
              >
                {capturingGps ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <HugeiconsIcon icon={Navigation03Icon} className="size-3.5" />
                )}
                <span>{capturingGps ? 'Locating...' : 'Use GPS'}</span>
              </Button>
            </div>

            {addrError && (
              <Alert variant="destructive">
                <AlertDescription className="text-xs">{addrError}</AlertDescription>
              </Alert>
            )}

            {!user?.phone && (
              <Field data-invalid={Boolean(addrFieldErrors.recipientPhone)}>
                <Input
                  value={addrRecipientPhone}
                  aria-invalid={Boolean(addrFieldErrors.recipientPhone)}
                  onChange={(e) => {
                    setAddrRecipientPhone(e.target.value);
                    setAddrFieldErrors((p) => ({ ...p, recipientPhone: undefined }));
                  }}
                  placeholder="Recipient Mobile Number *"
                />
                {addrFieldErrors.recipientPhone && (
                  <FieldError className="text-xs">{addrFieldErrors.recipientPhone}</FieldError>
                )}
              </Field>
            )}

            <Field data-invalid={Boolean(addrFieldErrors.line1)}>
              <Input
                value={addrLine1}
                aria-invalid={Boolean(addrFieldErrors.line1)}
                onChange={(e) => {
                  setAddrLine1(e.target.value);
                  setAddrFieldErrors((p) => ({ ...p, line1: undefined }));
                }}
                placeholder="Flat, House no., Building *"
              />
              {addrFieldErrors.line1 && (
                <FieldError className="text-xs">{addrFieldErrors.line1}</FieldError>
              )}
            </Field>
            <Input
              value={addrLine2}
              onChange={(e) => setAddrLine2(e.target.value)}
              placeholder="Area, Street, Landmark"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
              <Input
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                placeholder="City"
              />
              <Input
                value={addrState}
                onChange={(e) => setAddrState(e.target.value)}
                placeholder="State"
              />
              <Field data-invalid={Boolean(addrFieldErrors.pin)}>
                <Input
                  value={addrPin}
                  aria-invalid={Boolean(addrFieldErrors.pin)}
                  onChange={(e) => {
                    setAddrPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setAddrFieldErrors((p) => ({ ...p, pin: undefined }));
                  }}
                  placeholder="Pincode *"
                  inputMode="numeric"
                />
                {addrFieldErrors.pin && (
                  <FieldError className="text-xs">{addrFieldErrors.pin}</FieldError>
                )}
              </Field>
            </div>

            <Button type="submit" className="w-full" disabled={savingAddr || capturingGps}>
              {savingAddr ? 'Saving Address...' : 'Save & Deliver Here'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Online Payment Gateway Confirmation Dialog */}
      <Dialog
        open={Boolean(pendingPaymentOrder)}
        onOpenChange={(open) => {
          if (!open && pendingPaymentOrder) {
            const id = pendingPaymentOrder.orderId;
            setPendingPaymentOrder(null);
            router.push(`/orders/${encodeURIComponent(id)}`);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Complete {pendingPaymentOrder?.method} Payment</DialogTitle>
            <DialogDescription>
              Order{' '}
              <strong>
                #{pendingPaymentOrder?.orderNumber || pendingPaymentOrder?.orderId?.slice(0, 8)}
              </strong>{' '}
              has been created and is awaiting gateway payment confirmation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-4 py-3">
              <span className="text-muted-foreground">Amount Payable</span>
              <span className="text-lg font-bold">
                ₹{Number(pendingPaymentOrder?.amountInr || 0).toFixed(2)}
              </span>
            </div>
            {pendingPaymentOrder?.gatewayOrderId && (
              <p className="text-xs text-muted-foreground">
                Gateway Reference: <code>{pendingPaymentOrder.gatewayOrderId}</code>
              </p>
            )}
            <Button
              className="w-full"
              onClick={() => {
                if (!pendingPaymentOrder) return;
                const id = pendingPaymentOrder.orderId;
                setPendingPaymentOrder(null);
                router.push(`/orders/${encodeURIComponent(id)}`);
              }}
            >
              View Order &amp; Payment Status
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
