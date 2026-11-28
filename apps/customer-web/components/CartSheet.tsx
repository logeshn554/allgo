'use client';

import { DbMediaImage } from '@/components/DbMediaImage';
import { VegIndicator } from '@/components/VegBadge';
import { customerApi } from '@/lib/api';
import { storeHref } from '@/lib/store-ref';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Badge,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  HugeiconsIcon,
  ScrollArea,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Spinner,
  toast,
} from '@allgo/ui';
import {
  Add01Icon,
  ArrowRight01Icon,
  Delete02Icon,
  Remove01Icon,
  ShoppingCart01Icon,
  Store01Icon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface CartSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAuthenticated: boolean;
}

export function CartSheet({ open, onOpenChange, isAuthenticated }: CartSheetProps) {
  const [cart, setCart] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const skipNextCartEventRef = useRef(false);

  const loadCart = useCallback(async () => {
    if (!isAuthenticated) {
      setCart(null);
      return;
    }
    setLoading(true);
    try {
      const c = await customerApi.getCart();
      setCart(c);
    } catch {
      setCart(null);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (open) {
      void loadCart();
    }
  }, [open, loadCart]);

  useEffect(() => {
    const onCartUpdated = () => {
      if (skipNextCartEventRef.current) {
        skipNextCartEventRef.current = false;
        return;
      }
      if (open) void loadCart();
    };
    window.addEventListener('allgo:cart-updated', onCartUpdated);
    return () => window.removeEventListener('allgo:cart-updated', onCartUpdated);
  }, [open, loadCart]);

  const handleQty = async (cartItemId: string, nextQty: number) => {
    setBusyId(cartItemId);
    skipNextCartEventRef.current = true;
    try {
      const updated =
        nextQty <= 0
          ? await customerApi.removeCartItem(cartItemId)
          : await customerApi.updateCartItem(cartItemId, nextQty);
      setCart(updated);
    } catch (err: any) {
      skipNextCartEventRef.current = false;
      toast.add({
        title: 'Cart update failed',
        description: err?.message || 'Unable to update item quantity.',
        type: 'error',
        timeout: 4000,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    skipNextCartEventRef.current = true;
    try {
      await customerApi.clearCart();
      setCart({ items: [] });
      setClearDialogOpen(false);
      toast.add({
        title: 'Cart cleared',
        description: 'All items were removed from your cart.',
        type: 'info',
        timeout: 3000,
      });
    } catch (err: any) {
      skipNextCartEventRef.current = false;
      setClearDialogOpen(false);
      toast.add({
        title: 'Error',
        description: err?.message || 'Unable to clear cart.',
        type: 'error',
        timeout: 4000,
      });
    } finally {
      setClearing(false);
    }
  };

  const items = Array.isArray(cart?.items) ? cart.items : [];
  const totalCount = items.reduce((s: number, i: any) => s + Number(i.quantity || 1), 0);
  const subtotal = Number(
    cart?.pricing?.itemsSubtotalInr ??
      items.reduce(
        (s: number, i: any) =>
          s + Number(i.totalPriceInr || Number(i.unitPriceInr || 0) * i.quantity),
        0,
      ),
  );
  const payable = Number(cart?.pricing?.finalPayableAmountInr ?? subtotal);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-md">
        <SheetHeader className="border-b px-5 py-4">
          <div className="flex items-center justify-between pr-8">
            <SheetTitle className="flex items-center gap-2 text-base">
              <HugeiconsIcon icon={ShoppingCart01Icon} className="size-4 text-primary" />
              <span>Your Cart</span>
              {totalCount > 0 && (
                <Badge variant="secondary" className="text-[11px]">
                  {totalCount} {totalCount === 1 ? 'item' : 'items'}
                </Badge>
              )}
            </SheetTitle>
            {items.length > 0 && (
              <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
                <AlertDialogTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="xs"
                      className="gap-1 text-destructive hover:text-destructive"
                    />
                  }
                >
                  <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
                  <span>Clear</span>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Clear your cart?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will remove all {totalCount} item{totalCount === 1 ? '' : 's'} from your
                      active cart.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep Items</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      disabled={clearing}
                      onClick={() => void handleClear()}
                    >
                      {clearing ? 'Clearing...' : 'Clear Cart'}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
          <SheetDescription>
            {cart?.outlet?.name
              ? `Ordering from ${cart.outlet.name}`
              : 'Review items before proceeding to checkout.'}
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="flex flex-1 items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
            <Spinner />
            <span>Loading your cart...</span>
          </div>
        ) : !isAuthenticated ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <HugeiconsIcon icon={ShoppingCart01Icon} />
                </EmptyMedia>
                <EmptyTitle>Sign in to view your cart</EmptyTitle>
                <EmptyDescription>
                  Your cart, saved addresses, and exclusive offers sync across devices.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent className="flex-row justify-center gap-2">
                <Button
                  nativeButton={false}
                  size="sm"
                  render={<Link href="/login" onClick={() => onOpenChange(false)} />}
                >
                  Sign In
                </Button>
                <Button
                  nativeButton={false}
                  size="sm"
                  variant="outline"
                  render={<Link href="/signup" onClick={() => onOpenChange(false)} />}
                >
                  Sign Up
                </Button>
              </EmptyContent>
            </Empty>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <HugeiconsIcon icon={ShoppingCart01Icon} />
                </EmptyMedia>
                <EmptyTitle>Your cart is empty</EmptyTitle>
                <EmptyDescription>
                  Add delicious dishes or Quick Mart essentials to start an order.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  nativeButton={false}
                  size="sm"
                  render={<Link href="/" onClick={() => onOpenChange(false)} />}
                >
                  Explore Stores
                </Button>
              </EmptyContent>
            </Empty>
          </div>
        ) : (
          <>
            <ScrollArea className="flex-1 px-5 py-4">
              <div className="space-y-3">
                {cart?.outlet?.id && (
                  <Link
                    href={storeHref(cart.outlet.id)}
                    onClick={() => onOpenChange(false)}
                    className="flex items-center justify-between rounded-xl border bg-muted/30 px-3 py-2 text-xs hover:bg-muted/60 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <HugeiconsIcon icon={Store01Icon} className="size-3.5 text-primary" />
                      {cart.outlet.name}
                    </span>
                    <span className="text-primary font-medium">+ Add more</span>
                  </Link>
                )}

                {items.map((item: any) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap min-[380px]:flex-nowrap items-start justify-between gap-2.5 sm:gap-3 rounded-xl border bg-card p-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="size-12 shrink-0 overflow-hidden rounded-lg border bg-muted/30">
                        <DbMediaImage src={item.imageUrl} alt={item.name || 'Item'} />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <VegIndicator isVeg={item.isVeg} />
                          <span className="truncate text-sm font-semibold">{item.name}</span>
                        </div>
                        {item.variantName && (
                          <p className="text-[11px] text-muted-foreground">{item.variantName}</p>
                        )}
                        {Array.isArray(item.selectedOptions) && item.selectedOptions.length > 0 && (
                          <p className="text-[11px] text-muted-foreground truncate">
                            {item.selectedOptions.map((o: any) => o.optionName).join(', ')}
                          </p>
                        )}
                        <p className="text-xs font-bold">
                          ₹
                          {Number(
                            item.totalPriceInr || Number(item.unitPriceInr || 0) * item.quantity,
                          ).toFixed(0)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 rounded-lg border p-0.5">
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        disabled={busyId === item.id}
                        aria-label="Decrease quantity"
                        onClick={() => void handleQty(item.id, item.quantity - 1)}
                      >
                        <HugeiconsIcon icon={Remove01Icon} className="size-3" />
                      </Button>
                      <span className="w-5 text-center text-xs font-bold">{item.quantity}</span>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        disabled={busyId === item.id}
                        aria-label="Increase quantity"
                        onClick={() => void handleQty(item.id, item.quantity + 1)}
                      >
                        <HugeiconsIcon icon={Add01Icon} className="size-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>

            <SheetFooter className="border-t bg-muted/20 px-5 py-4 space-y-3">
              <div className="w-full space-y-1.5 text-sm">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Items Subtotal</span>
                  <span>₹{subtotal.toFixed(2)}</span>
                </div>
                <Separator />
                <div className="flex justify-between font-bold">
                  <span>Estimated Total</span>
                  <span>₹{payable.toFixed(2)}</span>
                </div>
              </div>
              <Button
                nativeButton={false}
                className="w-full gap-1.5"
                size="lg"
                render={<Link href="/checkout" onClick={() => onOpenChange(false)} />}
              >
                <span>Proceed to Checkout</span>
                <HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
