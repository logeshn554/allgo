'use client';

import type {
  AddressPickerProps,
  CartDrawerProps,
  CartLineItemProps,
  CatalogItemCardProps,
  OfferBadgeProps,
  OrderCardProps,
  OrderStatusTimelineProps,
  PriceSummaryProps,
  StoreCardProps,
} from '@org/app-core';
import { getOrderStatusLabel, getOrderTimelineSteps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Chip, Surface } from '@heroui/react';
import { cn } from '../../utils';
import { AppButton } from '../buttons/app-button';
import { AppEmptyState } from '../feedback/app-feedback';
import { AppDrawer } from '../modals/app-overlays';

export function OfferBadge({ title, discountLabel, code }: OfferBadgeProps) {
  return (
    <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-accent/25 bg-accent/10 px-3 py-1.5 text-xs">
      <Chip size="sm" color="accent" variant="soft">
        {discountLabel}
      </Chip>
      <span className="font-medium text-foreground">{title}</span>
      {code ? (
        <code className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent">
          {code}
        </code>
      ) : null}
    </div>
  );
}

export function StoreCard({ store, onSelect, onFollow, isFollowing = false }: StoreCardProps) {
  return (
    <Surface
      variant="default"
      className="flex flex-col justify-between gap-4 rounded-2xl border border-border p-4 transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-semibold text-foreground">{store.name}</h3>
            <Chip size="sm" color={store.isOpen ? 'success' : 'default'} variant="soft">
              {store.isOpen ? 'Open' : 'Closed'}
            </Chip>
          </div>
          <p className="text-xs text-muted capitalize">{store.category}</p>
        </div>
        {onFollow ? (
          <AppButton
            size="sm"
            variant={isFollowing ? 'secondary' : 'ghost'}
            onPress={() => onFollow(store.id)}
          >
            {isFollowing ? 'Following' : 'Follow'}
          </AppButton>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted">
        <div className="flex items-center gap-3">
          <span>{store.distanceKm.toFixed(1)} km away</span>
          <span>•</span>
          <span>
            {store.ratingAvg ? `${Number(store.ratingAvg).toFixed(1)} ★` : 'New'}
          </span>
          {store.minOrderAmount ? (
            <>
              <span>•</span>
              <span>Min {formatCurrency(Number(store.minOrderAmount))}</span>
            </>
          ) : null}
        </div>
        <AppButton size="sm" variant="primary" onPress={() => onSelect(store.id)}>
          View Store
        </AppButton>
      </div>
    </Surface>
  );
}

export function CatalogItemCard({
  item,
  quantityInCart = 0,
  onAdd,
  onUpdateQuantity,
}: CatalogItemCardProps) {
  return (
    <Surface
      variant="default"
      className="flex items-start justify-between gap-4 rounded-2xl border border-border p-4"
    >
      <div className="flex min-w-0 flex-1 gap-3">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name}
            className="h-16 w-16 shrink-0 rounded-xl object-cover"
          />
        ) : null}
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="truncate text-sm font-semibold text-foreground">{item.name}</h4>
            {!item.isAvailable ? (
              <Chip size="sm" color="danger" variant="soft">
                Unavailable
              </Chip>
            ) : null}
          </div>
          {item.description ? (
            <p className="line-clamp-2 text-xs text-muted">{item.description}</p>
          ) : null}
          <p className="text-sm font-semibold text-foreground">
            {formatCurrency(item.basePrice)}
          </p>
        </div>
      </div>

      <div className="shrink-0">
        {quantityInCart > 0 && onUpdateQuantity ? (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface p-1">
            <AppButton
              size="sm"
              variant="ghost"
              isIconOnly
              aria-label={`Decrease ${item.name} quantity`}
              onPress={() => onUpdateQuantity(item.id, quantityInCart - 1)}
            >
              -
            </AppButton>
            <span className="min-w-6 text-center text-sm font-semibold text-foreground">
              {quantityInCart}
            </span>
            <AppButton
              size="sm"
              variant="ghost"
              isIconOnly
              aria-label={`Increase ${item.name} quantity`}
              isDisabled={!item.isAvailable}
              onPress={() => onUpdateQuantity(item.id, quantityInCart + 1)}
            >
              +
            </AppButton>
          </div>
        ) : (
          <AppButton
            size="sm"
            variant="primary"
            isDisabled={!item.isAvailable}
            onPress={() => onAdd(item.id)}
          >
            Add
          </AppButton>
        )}
      </div>
    </Surface>
  );
}

export function CartLineItem({ item, onUpdateQuantity, onRemove }: CartLineItemProps) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border py-3 last:border-b-0">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
        <p className="text-xs text-muted">
          {formatCurrency(item.unitPrice)} × {item.quantity}
        </p>
        {item.notes ? <p className="text-xs text-muted italic">{item.notes}</p> : null}
      </div>

      <div className="flex items-center gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface p-0.5">
          <AppButton
            size="sm"
            variant="ghost"
            isIconOnly
            aria-label={`Decrease ${item.name}`}
            onPress={() => onUpdateQuantity(item.quantity - 1)}
          >
            -
          </AppButton>
          <span className="min-w-5 text-center text-xs font-semibold text-foreground">
            {item.quantity}
          </span>
          <AppButton
            size="sm"
            variant="ghost"
            isIconOnly
            aria-label={`Increase ${item.name}`}
            onPress={() => onUpdateQuantity(item.quantity + 1)}
          >
            +
          </AppButton>
        </div>
        <AppButton
          size="sm"
          variant="ghost"
          aria-label={`Remove ${item.name}`}
          onPress={onRemove}
        >
          Remove
        </AppButton>
      </div>
    </div>
  );
}

export function PriceSummary({ summary, currency = 'INR' }: PriceSummaryProps) {
  return (
    <div className="space-y-2 rounded-xl border border-border bg-surface p-4 text-sm">
      <div className="flex items-center justify-between text-muted">
        <span>Subtotal</span>
        <span>{formatCurrency(summary.subtotal, currency)}</span>
      </div>
      <div className="flex items-center justify-between text-muted">
        <span>Delivery fee</span>
        <span>{formatCurrency(summary.deliveryFee, currency)}</span>
      </div>
      <div className="flex items-center justify-between text-muted">
        <span>Taxes</span>
        <span>{formatCurrency(summary.taxAmount, currency)}</span>
      </div>
      {summary.discountAmount > 0 ? (
        <div className="flex items-center justify-between text-success">
          <span>Discount</span>
          <span>-{formatCurrency(summary.discountAmount, currency)}</span>
        </div>
      ) : null}
      <div className="flex items-center justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
        <span>Total</span>
        <span>{formatCurrency(summary.totalAmount, currency)}</span>
      </div>
    </div>
  );
}

export function CartDrawer({
  isOpen,
  onClose,
  items,
  summary,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
  isCheckingOut = false,
}: CartDrawerProps) {
  return (
    <AppDrawer
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Your Cart"
      description={
        items.length > 0
          ? `${items.reduce((sum, item) => sum + item.quantity, 0)} item(s) ready for checkout`
          : 'Review items before placing your order'
      }
      footer={
        items.length > 0 ? (
          <div className="flex w-full flex-col gap-3">
            <PriceSummary summary={summary} />
            <AppButton
              variant="primary"
              className="w-full"
              isLoading={isCheckingOut}
              loadingText="Placing order..."
              onPress={onCheckout}
            >
              Checkout • {formatCurrency(summary.totalAmount)}
            </AppButton>
          </div>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <AppEmptyState
          title="Your cart is empty"
          description="Add items from a store catalog to get started."
          action={
            <AppButton variant="secondary" onPress={onClose}>
              Browse Stores
            </AppButton>
          }
        />
      ) : (
        <div className="divide-y divide-border">
          {items.map((item) => (
            <CartLineItem
              key={item.id}
              item={item}
              onUpdateQuantity={(qty) => onUpdateQuantity(item.id, qty)}
              onRemove={() => onRemoveItem(item.id)}
            />
          ))}
        </div>
      )}
    </AppDrawer>
  );
}

export function OrderCard({ order, onSelect, actionLabel, onAction }: OrderCardProps) {
  const statusColor =
    order.status === 'delivered'
      ? 'success'
      : order.status === 'cancelled' || order.status === 'failed_delivery'
        ? 'danger'
        : 'accent';

  return (
    <Surface
      variant="default"
      className="flex flex-col gap-3 rounded-2xl border border-border p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-foreground">
              #{order.orderNumber}
            </span>
            <Chip size="sm" color={statusColor} variant="soft">
              {getOrderStatusLabel(order.status)}
            </Chip>
          </div>
          <p className="text-xs text-muted">
            {new Date(order.createdAt).toLocaleString()}
          </p>
        </div>
        <p className="text-sm font-semibold text-foreground">
          {formatCurrency(Number(order.totalAmount))}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        {onSelect ? (
          <AppButton size="sm" variant="secondary" onPress={() => onSelect(order.id)}>
            Details
          </AppButton>
        ) : null}
        {actionLabel && onAction ? (
          <AppButton size="sm" variant="primary" onPress={() => onAction(order.id)}>
            {actionLabel}
          </AppButton>
        ) : null}
      </div>
    </Surface>
  );
}

export function OrderStatusTimeline({ status, steps }: OrderStatusTimelineProps) {
  const timelineSteps = steps ?? getOrderTimelineSteps(status);

  return (
    <div className="space-y-3" aria-label="Order status timeline">
      {timelineSteps.map((step, index) => (
        <div key={step.status} className="flex items-start gap-3">
          <div className="flex flex-col items-center">
            <span
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold',
                step.completed
                  ? 'border-success bg-success text-white'
                  : step.current
                    ? 'border-accent bg-accent text-accent-foreground'
                    : 'border-border bg-surface text-muted',
              )}
            >
              {step.completed ? '✓' : index + 1}
            </span>
            {index < timelineSteps.length - 1 ? (
              <span
                className={cn(
                  'mt-1 h-5 w-0.5',
                  step.completed ? 'bg-success' : 'bg-border',
                )}
              />
            ) : null}
          </div>
          <div className="pt-0.5">
            <p
              className={cn(
                'text-sm font-medium',
                step.current || step.completed ? 'text-foreground' : 'text-muted',
              )}
            >
              {step.label}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AddressPicker({
  addresses,
  selectedId,
  onSelect,
  onAddNew,
}: AddressPickerProps) {
  if (addresses.length === 0) {
    return (
      <AppEmptyState
        title="No saved addresses"
        description="Add a delivery address to continue."
        action={
          onAddNew ? (
            <AppButton variant="primary" onPress={onAddNew}>
              Add Address
            </AppButton>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2">
        {addresses.map((address) => {
          const isSelected = address.id === selectedId;
          return (
            <button
              key={address.id}
              type="button"
              onClick={() => onSelect(address.id)}
              className={cn(
                'flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors',
                isSelected
                  ? 'border-accent bg-accent/10'
                  : 'border-border bg-surface hover:border-foreground/30',
              )}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{address.label}</span>
                  {address.isDefault ? (
                    <Chip size="sm" color="default" variant="soft">
                      Default
                    </Chip>
                  ) : null}
                </div>
                <p className="truncate text-xs text-muted">
                  {address.addressLine1}, {address.city}
                </p>
              </div>
              <span
                aria-hidden="true"
                className={cn(
                  'mt-1 h-4 w-4 shrink-0 rounded-full border',
                  isSelected ? 'border-4 border-accent bg-surface' : 'border-border',
                )}
              />
            </button>
          );
        })}
      </div>

      {onAddNew ? (
        <AppButton size="sm" variant="secondary" onPress={onAddNew}>
          + Add New Address
        </AppButton>
      ) : null}
    </div>
  );
}
