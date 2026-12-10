'use client';

import { useEffect, useState } from 'react';
import type {
  DeliveryJobCardProps,
  DutyToggleProps,
  EarningsListProps,
  LocationPickerProps,
  RideEstimateCardProps,
  RideRequestFormProps,
  TripStatusCardProps,
} from '@org/app-core';
import {
  DELIVERY_JOB_STATUSES,
  detectCurrentLocation,
  geocodeAddress,
  reverseGeocode,
  searchAddressSuggestions,
  type GeocodedLocation,
  formatRideEstimateSummary,
  getDeliveryStatusLabel,
  getRideStatusLabel,
} from '@org/app-core';
import type { DeliveryJobStatus } from '@org/constants';
import { formatCurrency } from '@org/utils';
import { Chip, Input, Surface, Switch } from '@heroui/react';
import { cn } from '../../utils';
import { AppButton } from '../buttons/app-button';
import { AppEmptyState } from '../feedback/app-feedback';
import { MapPreview } from './map-preview';

export function LocationPicker({
  value,
  address = '',
  onChange,
  onUseCurrentLocation,
  isLocating = false,
}: LocationPickerProps) {
  const [text, setText] = useState(address);
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodedLocation[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (address && address !== text) {
      setText(address);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  const handleGeocode = async () => {
    const trimmed = text.trim();
    if (trimmed.length < 3) {
      setSearchError('Enter at least 3 characters to search.');
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const results = await searchAddressSuggestions(trimmed, 5);
      if (results.length === 0) {
        setSearchError('No matching address found. Try a nearby landmark or city.');
        setSuggestions([]);
        return;
      }
      setSuggestions(results);
      const first = results[0];
      setText(first.displayName);
      onChange({ latitude: first.latitude, longitude: first.longitude }, first.displayName);
    } catch {
      setSearchError('Unable to reach geocoding service.');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSuggestion = (item: GeocodedLocation) => {
    setText(item.displayName);
    setSuggestions([]);
    setSearchError(null);
    onChange({ latitude: item.latitude, longitude: item.longitude }, item.displayName);
  };

  const handleNudgePin = async (dLat: number, dLng: number) => {
    if (!value) return;
    const nextPoint = {
      latitude: Number((value.latitude + dLat).toFixed(6)),
      longitude: Number((value.longitude + dLng).toFixed(6)),
    };
    onChange(nextPoint, text || 'Pinned Location');
    const rev = await reverseGeocode(nextPoint);
    if (rev) {
      setText(rev.displayName);
      onChange(nextPoint, rev.displayName);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            setSearchError(null);
            if (value) {
              onChange(value, next);
            }
          }}
          placeholder="Search street, landmark, or area..."
          aria-label="Location address"
          className="min-w-0 flex-1"
        />
        <AppButton
          size="sm"
          variant="outline"
          isLoading={searching}
          isDisabled={text.trim().length < 3}
          onPress={() => void handleGeocode()}
        >
          Find on Map
        </AppButton>
        <AppButton
          size="sm"
          variant="secondary"
          isLoading={isLocating}
          loadingText="Locating..."
          onPress={onUseCurrentLocation}
        >
          Use Current GPS
        </AppButton>
      </div>
      {suggestions.length > 1 ? (
        <div className="divide-y divide-separator rounded-xl border border-border bg-surface shadow-sm">
          {suggestions.map((item) => (
            <button
              key={`${item.latitude}-${item.longitude}`}
              type="button"
              onClick={() => handleSelectSuggestion(item)}
              className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-surface-secondary"
            >
              <span className="line-clamp-2 font-medium text-foreground">{item.displayName}</span>
              <span className="shrink-0 font-mono text-[10px] text-muted">Pin</span>
            </button>
          ))}
        </div>
      ) : null}
      {searchError ? <p className="text-xs text-danger">{searchError}</p> : null}
      {value ? (
        <div className="space-y-2">
          <MapPreview point={value} label={text.trim() || 'Selected Location'} compact />
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-secondary px-3 py-1.5 text-[11px] text-muted">
            <span>Fine-tune map pin:</span>
            <div className="flex items-center gap-1">
              <AppButton size="sm" variant="ghost" onPress={() => void handleNudgePin(0.0008, 0)}>
                N
              </AppButton>
              <AppButton size="sm" variant="ghost" onPress={() => void handleNudgePin(-0.0008, 0)}>
                S
              </AppButton>
              <AppButton size="sm" variant="ghost" onPress={() => void handleNudgePin(0, -0.0008)}>
                W
              </AppButton>
              <AppButton size="sm" variant="ghost" onPress={() => void handleNudgePin(0, 0.0008)}>
                E
              </AppButton>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted">No location pinned yet. Search or use GPS.</p>
      )}
    </div>
  );
}

export function RideRequestForm({
  categories,
  pickup,
  dropoff,
  onPickupChange,
  onDropoffChange,
  onEstimate,
  isEstimating = false,
}: RideRequestFormProps) {
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [locating, setLocating] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleUseGpsPickup = async () => {
    setLocating(true);
    setFormError(null);
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        setFormError('Unable to detect GPS location. Enter pickup address manually.');
        return;
      }
      setPickupAddress(detected.displayName);
      onPickupChange(
        { latitude: detected.latitude, longitude: detected.longitude },
        detected.displayName,
      );
    } finally {
      setLocating(false);
    }
  };

  const handleEstimateClick = async () => {
    setFormError(null);
    setResolving(true);
    try {
      let resolvedPickup = pickup;
      if (!resolvedPickup && pickupAddress.trim().length >= 3) {
        const g = await geocodeAddress(pickupAddress.trim());
        if (g) {
          resolvedPickup = { latitude: g.latitude, longitude: g.longitude };
          onPickupChange(resolvedPickup, g.displayName);
        }
      }
      let resolvedDropoff = dropoff;
      if (!resolvedDropoff && dropoffAddress.trim().length >= 3) {
        const g = await geocodeAddress(dropoffAddress.trim());
        if (g) {
          resolvedDropoff = { latitude: g.latitude, longitude: g.longitude };
          onDropoffChange(resolvedDropoff, g.displayName);
        }
      }
      if (!resolvedPickup || !resolvedDropoff) {
        setFormError('Enter valid pickup and dropoff addresses or use GPS.');
        return;
      }
      onEstimate();
    } finally {
      setResolving(false);
    }
  };

  return (
    <Surface variant="default" className="space-y-4 rounded-2xl border border-border p-4">
      <div className="space-y-3">
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="block text-xs font-medium text-muted">Pickup</label>
            <AppButton
              size="sm"
              variant="secondary"
              isLoading={locating}
              loadingText="Locating..."
              onPress={() => void handleUseGpsPickup()}
            >
              Use Current GPS
            </AppButton>
          </div>
          <Input
            value={pickupAddress}
            onChange={(e) => {
              const next = e.target.value;
              setPickupAddress(next);
              setFormError(null);
              if (pickup) {
                onPickupChange(pickup, next);
              }
            }}
            placeholder="Pickup location"
            aria-label="Pickup location"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Dropoff</label>
          <Input
            value={dropoffAddress}
            onChange={(e) => {
              const next = e.target.value;
              setDropoffAddress(next);
              setFormError(null);
              if (dropoff) {
                onDropoffChange(dropoff, next);
              }
            }}
            placeholder="Where to?"
            aria-label="Dropoff location"
          />
        </div>
      </div>

      {formError ? <p className="text-xs text-danger">{formError}</p> : null}

      {categories.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <Chip key={cat.id} size="sm" variant="soft" color="default">
              {cat.name} ({cat.vehicleType})
            </Chip>
          ))}
        </div>
      ) : null}

      <AppButton
        variant="primary"
        className="w-full"
        isDisabled={(!pickup && pickupAddress.trim().length < 3) || (!dropoff && dropoffAddress.trim().length < 3)}
        isLoading={isEstimating || resolving}
        loadingText={resolving ? 'Locating addresses...' : 'Calculating fare...'}
        onPress={() => void handleEstimateClick()}
      >
        Get Fare Estimate
      </AppButton>
    </Surface>
  );
}

export function RideEstimateCard({
  estimate,
  selected = false,
  onSelect,
}: RideEstimateCardProps) {
  const summary = formatRideEstimateSummary(estimate);

  return (
    <button
      type="button"
      onClick={() => onSelect(estimate.categoryId)}
      className={cn(
        'flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors',
        selected
          ? 'border-accent bg-accent/10'
          : 'border-border bg-surface hover:border-foreground/30',
      )}
    >
      <div className="space-y-1">
        <p className="text-sm font-semibold text-foreground">{summary.title}</p>
        <p className="text-xs text-muted">{summary.etaLabel}</p>
      </div>
      <p className="text-base font-bold text-foreground">{summary.fareLabel}</p>
    </button>
  );
}

export function TripStatusCard({ trip, onCancel, onSafetyReport }: TripStatusCardProps) {
  const isTerminal =
    trip.status === 'completed' ||
    trip.status === 'cancelled_by_customer' ||
    trip.status === 'cancelled_by_partner' ||
    trip.status === 'cancelled_by_system';

  return (
    <Surface variant="default" className="space-y-3 rounded-2xl border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-foreground">
              #{trip.id.slice(0, 8)}
            </span>
            <Chip
              size="sm"
              color={trip.status === 'completed' ? 'success' : 'accent'}
              variant="soft"
            >
              {getRideStatusLabel(trip.status)}
            </Chip>
          </div>
          <p className="text-xs text-muted">
            {trip.pickupAddress} → {trip.dropoffAddress}
          </p>
        </div>
        <p className="text-sm font-semibold text-foreground">
          {formatCurrency(Number(trip.finalFare ?? trip.estimatedFare))}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        {onSafetyReport ? (
          <AppButton size="sm" variant="secondary" onPress={onSafetyReport}>
            Safety
          </AppButton>
        ) : null}
        {onCancel && !isTerminal ? (
          <AppButton size="sm" variant="danger" onPress={onCancel}>
            Cancel Ride
          </AppButton>
        ) : null}
      </div>
    </Surface>
  );
}

const NEXT_DELIVERY_STATUS: Partial<Record<DeliveryJobStatus, DeliveryJobStatus>> = {
  [DELIVERY_JOB_STATUSES.ACCEPTED]: DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT,
  [DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT]: DELIVERY_JOB_STATUSES.PICKED_UP,
  [DELIVERY_JOB_STATUSES.PICKED_UP]: DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER,
  [DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER]: DELIVERY_JOB_STATUSES.DELIVERED,
};

export function DeliveryJobCard({
  job,
  onAccept,
  onAdvanceStatus,
}: DeliveryJobCardProps) {
  const nextStatus = NEXT_DELIVERY_STATUS[job.status];

  return (
    <Surface variant="default" className="space-y-3 rounded-2xl border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-foreground">
              Order {job.orderId.slice(0, 8)}
            </span>
            <Chip size="sm" color="accent" variant="soft">
              {getDeliveryStatusLabel(job.status)}
            </Chip>
          </div>
          {job.estimatedDistanceKm ? (
            <p className="text-xs text-muted">{Number(job.estimatedDistanceKm).toFixed(1)} km</p>
          ) : null}
        </div>
        <p className="text-sm font-semibold text-foreground">
          {formatCurrency(Number(job.payoutAmount))}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        {(job.status === DELIVERY_JOB_STATUSES.OFFERED ||
          job.status === DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT) &&
        onAccept ? (
          <AppButton size="sm" variant="primary" onPress={() => onAccept(job.id)}>
            Accept Job
          </AppButton>
        ) : null}
        {nextStatus && onAdvanceStatus ? (
          <AppButton
            size="sm"
            variant="primary"
            onPress={() => onAdvanceStatus(job.id, nextStatus)}
          >
            Mark {getDeliveryStatusLabel(nextStatus)}
          </AppButton>
        ) : null}
      </div>
    </Surface>
  );
}

export function DutyToggle({
  isOnline,
  activeCapability,
  onToggle,
  isLoading = false,
}: DutyToggleProps) {
  return (
    <Surface
      variant="default"
      className="flex items-center justify-between gap-4 rounded-2xl border border-border p-4"
    >
      <div className="space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-foreground">
            {isOnline ? 'Online' : 'Offline'}
          </span>
          <Chip size="sm" color={isOnline ? 'success' : 'default'} variant="soft">
            {isOnline ? 'Accepting Jobs' : 'Paused'}
          </Chip>
        </div>
        {activeCapability ? (
          <p className="text-xs text-muted capitalize">Mode: {activeCapability}</p>
        ) : null}
      </div>
      <Switch
        isSelected={isOnline}
        isDisabled={isLoading}
        onChange={onToggle}
        aria-label="Toggle partner duty status"
      />
    </Surface>
  );
}

export function EarningsList({
  items,
  totalEarnings,
  currency = 'INR',
}: EarningsListProps) {
  return (
    <div className="space-y-4">
      <Surface variant="default" className="rounded-2xl border border-border p-4">
        <p className="text-xs font-medium text-muted">Total Net Earnings</p>
        <p className="mt-1 text-2xl font-bold text-foreground">
          {formatCurrency(totalEarnings, currency)}
        </p>
      </Surface>

      {items.length === 0 ? (
        <AppEmptyState
          title="No earnings yet"
          description="Completed deliveries and rides will appear here."
        />
      ) : (
        <Surface variant="default" className="divide-y divide-border rounded-2xl border border-border">
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 p-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground capitalize">
                  {item.sourceType.replaceAll('_', ' ')}
                </p>
                <p className="text-xs text-muted">
                  {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold text-success">
                  +{formatCurrency(Number(item.netAmount), currency)}
                </p>
                <p className="text-xs text-muted">
                  Gross {formatCurrency(Number(item.grossAmount), currency)}
                </p>
              </div>
            </div>
          ))}
        </Surface>
      )}
    </div>
  );
}
