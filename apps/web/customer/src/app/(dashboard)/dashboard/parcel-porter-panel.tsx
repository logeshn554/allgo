'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, Chip } from '@heroui/react';
import { PARCEL_SIZES } from '@org/constants';
import {
  AppButton,
  AppInput,
  AppSelect,
  LocationPicker,
  MapPreview,
  appToast,
  detectCurrentLocation,
} from '@org/ui-web';
import { formatCurrency } from '@org/utils';
import { customerApi } from '../../../lib/auth';

interface ParcelEstimateResponse {
  distanceKm: number;
  estimatedMinutes: number;
  fee: number;
  currency?: string;
}

interface ParcelRow {
  id: string;
  orderNumber?: string;
  status: string;
  pickupAddress: string;
  dropoffAddress: string;
  packageSize: string;
  recipientName: string;
  recipientPhone: string;
  totalAmount?: string | number;
  deliveryFee?: string | number;
  createdAt?: string;
}

const VEHICLE_TIERS = [
  {
    size: PARCEL_SIZES.DOCUMENT,
    title: 'Documents & Keys',
    vehicle: '2-Wheeler Express',
    capacity: 'Up to 2 kg',
    eta: '15–25 min',
  },
  {
    size: PARCEL_SIZES.SMALL,
    title: 'Small Box / Tiffin',
    vehicle: '2-Wheeler Courier',
    capacity: 'Up to 10 kg',
    eta: '20–30 min',
  },
  {
    size: PARCEL_SIZES.MEDIUM,
    title: 'Medium Cargo',
    vehicle: '3-Wheeler Loader',
    capacity: 'Up to 50 kg',
    eta: '25–40 min',
  },
  {
    size: PARCEL_SIZES.LARGE,
    title: 'Large / Shifting',
    vehicle: 'Mini-Truck (Porter)',
    capacity: 'Up to 250 kg',
    eta: '35–55 min',
  },
] as const;

export function ParcelPorterPanel() {
  const [pickupPoint, setPickupPoint] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffPoint, setDropoffPoint] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [packageSize, setPackageSize] = useState<string>(PARCEL_SIZES.SMALL);
  const [packageDescription, setPackageDescription] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cod' | 'wallet'>('online');
  const [locatingField, setLocatingField] = useState<'pickup' | 'dropoff' | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [estimate, setEstimate] = useState<ParcelEstimateResponse | null>(null);
  const [parcels, setParcels] = useState<ParcelRow[]>([]);
  const idempotencyKeyRef = useRef<string | null>(null);

  const loadParcels = useCallback(async () => {
    try {
      const list = await customerApi.get<ParcelRow[]>('/orders/parcels/mine');
      setParcels(Array.isArray(list) ? list : []);
    } catch {
      // Ignore if customer has no parcels yet
    }
  }, []);

  useEffect(() => {
    void loadParcels();
  }, [loadParcels]);

  const handleUseGps = async (target: 'pickup' | 'dropoff') => {
    setLocatingField(target);
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        appToast.danger('GPS unavailable', 'Allow location access or search by address.');
        return;
      }
      const pt = { latitude: detected.latitude, longitude: detected.longitude };
      if (target === 'pickup') {
        setPickupPoint(pt);
        setPickupAddress(detected.displayName);
      } else {
        setDropoffPoint(pt);
        setDropoffAddress(detected.displayName);
      }
      setEstimate(null);
    } finally {
      setLocatingField(null);
    }
  };

  const handleEstimate = async () => {
    if (!pickupPoint || !dropoffPoint) {
      appToast.danger('Locations required', 'Pin both pickup and dropoff on the map first.');
      return;
    }
    setEstimating(true);
    try {
      const res = await customerApi.post<ParcelEstimateResponse>('/orders/parcels/estimate', {
        pickupLatitude: pickupPoint.latitude,
        pickupLongitude: pickupPoint.longitude,
        dropoffLatitude: dropoffPoint.latitude,
        dropoffLongitude: dropoffPoint.longitude,
        packageSize,
      });
      setEstimate(res);
    } catch (err) {
      appToast.danger('Estimate failed', err instanceof Error ? err.message : 'Unable to calculate fare');
    } finally {
      setEstimating(false);
    }
  };

  const handleBookParcel = async () => {
    if (!pickupPoint || !dropoffPoint) {
      appToast.danger('Locations required', 'Pin both pickup and dropoff on the map.');
      return;
    }
    if (recipientName.trim().length < 2 || recipientPhone.trim().length < 7) {
      appToast.danger('Recipient required', 'Enter recipient name and valid phone number.');
      return;
    }
    setSubmitting(true);
    try {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = `parcel_${crypto.randomUUID()}`;
      }
      await customerApi.post('/orders/parcels/request', {
        pickupLatitude: pickupPoint.latitude,
        pickupLongitude: pickupPoint.longitude,
        dropoffLatitude: dropoffPoint.latitude,
        dropoffLongitude: dropoffPoint.longitude,
        pickupAddress: pickupAddress.trim() || 'Pinned Pickup',
        dropoffAddress: dropoffAddress.trim() || 'Pinned Dropoff',
        packageSize,
        packageDescription: packageDescription.trim() || undefined,
        recipientName: recipientName.trim(),
        recipientPhone: recipientPhone.trim(),
        paymentMethod,
        idempotencyKey: idempotencyKeyRef.current,
      });
      idempotencyKeyRef.current = null;
      setEstimate(null);
      setPackageDescription('');
      appToast.success('Parcel booked', 'Searching for the nearest AllGo courier partner.');
      await loadParcels();
    } catch (err) {
      appToast.danger('Booking failed', err instanceof Error ? err.message : 'Unable to book parcel');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="rounded-3xl border border-border bg-surface p-2 shadow-surface sm:p-4">
        <Card.Header>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Card.Title className="text-xl font-bold">
                Send a Parcel (Porter-Style On-Demand Courier)
              </Card.Title>
              <p className="mt-1 text-xs text-muted">
                Choose exact pickup &amp; dropoff locations on the map, pick a vehicle tier, and get
                instant door-to-door courier delivery.
              </p>
            </div>
            <Chip size="sm" color="accent" variant="soft">
              Live Map Pin &amp; OTP Handoff
            </Chip>
          </div>
        </Card.Header>
        <Card.Content className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2 rounded-2xl border border-border bg-background/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-success">
                1. Pickup Location
              </p>
              <LocationPicker
                value={pickupPoint}
                address={pickupAddress}
                isLocating={locatingField === 'pickup'}
                onUseCurrentLocation={() => void handleUseGps('pickup')}
                onChange={(pt, addr) => {
                  setPickupPoint(pt);
                  setPickupAddress(addr);
                  setEstimate(null);
                }}
              />
            </div>

            <div className="space-y-2 rounded-2xl border border-border bg-background/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-danger">
                2. Dropoff Location
              </p>
              <LocationPicker
                value={dropoffPoint}
                address={dropoffAddress}
                isLocating={locatingField === 'dropoff'}
                onUseCurrentLocation={() => void handleUseGps('dropoff')}
                onChange={(pt, addr) => {
                  setDropoffPoint(pt);
                  setDropoffAddress(addr);
                  setEstimate(null);
                }}
              />
            </div>
          </div>

          {pickupPoint && dropoffPoint ? (
            <MapPreview
              pickup={pickupPoint}
              dropoff={dropoffPoint}
              pickupLabel={pickupAddress || 'Pickup'}
              dropoffLabel={dropoffAddress || 'Dropoff'}
              label="Live Parcel Route"
            />
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              3. Choose Vehicle &amp; Package Tier
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {VEHICLE_TIERS.map((tier) => {
                const active = packageSize === tier.size;
                return (
                  <button
                    key={tier.size}
                    type="button"
                    onClick={() => {
                      setPackageSize(tier.size);
                      setEstimate(null);
                    }}
                    className={`rounded-2xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-accent bg-accent/10 shadow-sm'
                        : 'border-border bg-surface hover:border-foreground/30'
                    }`}
                  >
                    <p className="text-sm font-semibold text-foreground">{tier.vehicle}</p>
                    <p className="text-xs text-muted">{tier.title}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-accent">
                      <span>{tier.capacity}</span>
                      <span>{tier.eta}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <AppInput
              name="recipientName"
              label="Recipient Name"
              placeholder="Who is receiving?"
              isRequired
              value={recipientName}
              onChange={setRecipientName}
            />
            <AppInput
              name="recipientPhone"
              label="Recipient Phone"
              placeholder="10-digit mobile number"
              isRequired
              value={recipientPhone}
              onChange={setRecipientPhone}
            />
            <AppInput
              name="packageDescription"
              label="What's inside? (Optional)"
              placeholder="e.g. Laptop charger, tiffin, keys"
              value={packageDescription}
              onChange={setPackageDescription}
            />
            <AppSelect
              label="Payment Method"
              value={paymentMethod}
              onChange={(val) => setPaymentMethod(val as 'online' | 'cod' | 'wallet')}
              options={[
                { value: 'online', label: 'Online / UPI' },
                { value: 'cod', label: 'Cash on Delivery' },
                { value: 'wallet', label: 'AllGo Wallet' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface-secondary p-4">
            {estimate ? (
              <div className="space-y-0.5">
                <p className="text-xs text-muted">
                  Distance: {estimate.distanceKm.toFixed(1)} km · ETA ~{estimate.estimatedMinutes} min
                </p>
                <p className="text-lg font-bold text-foreground">
                  Estimated Courier Fare: {formatCurrency(estimate.fee)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted">
                Pin pickup and dropoff above, then calculate your upfront Porter-style fare.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <AppButton
                variant="outline"
                isLoading={estimating}
                loadingText="Calculating..."
                isDisabled={!pickupPoint || !dropoffPoint}
                onPress={() => void handleEstimate()}
              >
                Get Fare Estimate
              </AppButton>
              <AppButton
                variant="primary"
                isLoading={submitting}
                loadingText="Booking courier..."
                isDisabled={!pickupPoint || !dropoffPoint || !recipientName.trim() || !recipientPhone.trim()}
                onPress={() => void handleBookParcel()}
              >
                Book Parcel Pickup
              </AppButton>
            </div>
          </div>
        </Card.Content>
      </Card>

      {parcels.length > 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-surface">
          <h3 className="text-base font-semibold text-foreground">Your Recent Parcel Deliveries</h3>
          <div className="mt-3 divide-y divide-separator">
            {parcels.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      #{p.orderNumber || p.id.slice(0, 8)}
                    </span>
                    <Chip size="sm" variant="soft" color="accent">
                      {p.status.replace(/_/g, ' ').toUpperCase()}
                    </Chip>
                    <Chip size="sm" variant="soft" color="default">
                      {p.packageSize.toUpperCase()}
                    </Chip>
                  </div>
                  <p className="text-xs text-muted">
                    {p.pickupAddress} → {p.dropoffAddress}
                  </p>
                  <p className="text-[11px] text-muted">
                    Recipient: {p.recipientName} ({p.recipientPhone})
                  </p>
                </div>
                {p.status === 'pending' || p.status === 'assigned' ? (
                  <Button
                    size="sm"
                    variant="danger-soft"
                    onPress={async () => {
                      try {
                        await customerApi.post(`/orders/parcels/${p.id}/cancel`, {});
                        appToast.info('Parcel cancelled');
                        await loadParcels();
                      } catch (err) {
                        appToast.danger(
                          'Cancel failed',
                          err instanceof Error ? err.message : 'Unable to cancel parcel',
                        );
                      }
                    }}
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
