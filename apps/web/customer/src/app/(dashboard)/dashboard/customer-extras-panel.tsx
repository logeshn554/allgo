'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Card, Chip } from '@heroui/react';
import {
  AppButton,
  AppInput,
  LocationPicker,
  appToast,
  detectCurrentLocation,
  resolveCoordinatesFromAddress,
} from '@org/ui-web';
import { formatCurrency } from '@org/utils';
import { customerApi } from '../../../lib/auth';

export interface SavedAddressRow {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  state?: string;
  postalCode?: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

interface NotificationRow {
  id: string;
  title: string;
  body: string;
  eventType?: string;
  isRead: boolean;
  createdAt: string;
}

interface RideHistoryRow {
  id: string;
  requestId?: string;
  status: string;
  pickupAddress: string;
  dropoffAddress: string;
  startPin?: string | null;
  finalFare?: string | number | null;
  estimatedFare?: string | number | null;
  currency?: string;
  createdAt?: string;
}

export function CustomerAddressesPanel({
  addresses,
  onChanged,
}: {
  addresses: SavedAddressRow[];
  onChanged: () => Promise<void>;
}) {
  const [label, setLabel] = useState('Home');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleUseGps = async () => {
    setLocating(true);
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        appToast.danger('GPS unavailable', 'Allow location access or search manually.');
        return;
      }
      setPin({ latitude: detected.latitude, longitude: detected.longitude });
      if (detected.addressLine1) setAddressLine1(detected.addressLine1);
      if (detected.city) setCity(detected.city);
      if (detected.state) setStateName(detected.state);
      if (detected.postalCode) setPostalCode(detected.postalCode);
    } finally {
      setLocating(false);
    }
  };

  const handleAddAddress = async () => {
    if (!addressLine1.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      appToast.danger('Missing fields', 'Enter street address, city, state, and postal code.');
      return;
    }
    setSaving(true);
    try {
      let coords = pin;
      if (!coords) {
        const geo = await resolveCoordinatesFromAddress({
          addressLine1,
          city,
          state: stateName,
          postalCode,
        });
        if (!geo) {
          appToast.danger('Location not found', 'Use Current GPS or refine your address.');
          return;
        }
        coords = { latitude: geo.latitude, longitude: geo.longitude };
      }
      await customerApi.post('/customers/addresses', {
        label: label.trim() || 'Home',
        addressLine1: addressLine1.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        latitude: coords.latitude,
        longitude: coords.longitude,
        isDefault: addresses.length === 0,
      });
      setAddressLine1('');
      setCity('');
      setStateName('');
      setPostalCode('');
      setPin(null);
      appToast.success('Address saved', 'Added to your delivery addresses.');
      await onChanged();
    } catch (err) {
      appToast.danger('Save failed', err instanceof Error ? err.message : 'Unable to save address');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="rounded-3xl border border-border bg-surface p-2 shadow-surface sm:p-4">
        <Card.Header>
          <Card.Title className="text-lg font-bold">Add a New Delivery Address</Card.Title>
        </Card.Header>
        <Card.Content className="space-y-4">
          <LocationPicker
            value={pin}
            address={addressLine1}
            isLocating={locating}
            onUseCurrentLocation={() => void handleUseGps()}
            onChange={(pt, addr) => {
              setPin(pt);
              if (addr && !addressLine1) setAddressLine1(addr);
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <AppInput name="label" label="Label" placeholder="Home / Work" value={label} onChange={setLabel} />
            <AppInput name="addressLine1" label="Street Address" placeholder="Street & landmark" isRequired value={addressLine1} onChange={setAddressLine1} />
            <AppInput name="city" label="City" placeholder="City" isRequired value={city} onChange={setCity} />
            <AppInput name="stateName" label="State" placeholder="State" isRequired value={stateName} onChange={setStateName} />
            <AppInput name="postalCode" label="Postal Code" placeholder="Postal code" isRequired value={postalCode} onChange={setPostalCode} />
          </div>
          <AppButton variant="primary" isLoading={saving} loadingText="Saving..." onPress={() => void handleAddAddress()}>
            Save Address
          </AppButton>
        </Card.Content>
      </Card>

      <div className="rounded-2xl border border-border bg-surface p-5 shadow-surface">
        <h3 className="text-base font-semibold text-foreground">Saved Addresses ({addresses.length})</h3>
        <div className="mt-3 divide-y divide-separator">
          {addresses.map((addr) => (
            <div key={addr.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{addr.label}</span>
                  {addr.isDefault ? (
                    <Chip size="sm" color="success" variant="soft">Default</Chip>
                  ) : null}
                </div>
                <p className="text-xs text-muted">
                  {addr.addressLine1}, {addr.city}
                  {addr.postalCode ? ` - ${addr.postalCode}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!addr.isDefault ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      await customerApi.patch(`/customers/addresses/${addr.id}`, { isDefault: true });
                      appToast.success('Default address updated');
                      await onChanged();
                    }}
                  >
                    Set Default
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="danger-soft"
                  onPress={async () => {
                    await customerApi.delete(`/customers/addresses/${addr.id}`);
                    appToast.info('Address deleted');
                    await onChanged();
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CustomerNotificationsPanel() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await customerApi.get<NotificationRow[]>('/notifications');
      setItems(Array.isArray(res) ? res : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-surface">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-foreground">Notifications</h2>
          {unreadCount > 0 ? (
            <Chip size="sm" color="accent" variant="soft">{unreadCount} unread</Chip>
          ) : null}
        </div>
        {unreadCount > 0 ? (
          <Button
            size="sm"
            variant="outline"
            onPress={async () => {
              await customerApi.patch('/notifications/read-all', {});
              appToast.success('All notifications marked read');
              await load();
            }}
          >
            Mark All Read
          </Button>
        ) : null}
      </div>

      {loading ? (
        <p className="mt-4 text-sm text-muted">Loading notifications...</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No notifications yet.</p>
      ) : (
        <div className="mt-4 divide-y divide-separator">
          {items.map((item) => (
            <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="space-y-0.5">
                <p className={`text-sm ${item.isRead ? 'text-muted' : 'font-semibold text-foreground'}`}>
                  {item.title}
                </p>
                <p className="text-xs text-muted">{item.body}</p>
              </div>
              {!item.isRead ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onPress={async () => {
                    await customerApi.patch(`/notifications/${item.id}/read`, {});
                    await load();
                  }}
                >
                  Mark Read
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomerMyRidesPanel({ refreshSignal }: { refreshSignal: number }) {
  const [rides, setRides] = useState<RideHistoryRow[]>([]);

  const loadRides = useCallback(async () => {
    try {
      const list = await customerApi.get<RideHistoryRow[]>('/rides/mine');
      setRides(Array.isArray(list) ? list : []);
    } catch {
      // Ignore if no rides
    }
  }, []);

  useEffect(() => {
    void loadRides();
  }, [loadRides, refreshSignal]);

  if (rides.length === 0) return null;

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-surface">
      <h3 className="text-base font-semibold text-foreground">Your Active &amp; Recent Rides</h3>
      <div className="mt-3 divide-y divide-separator">
        {rides.map((r) => {
          const isActive = !['completed', 'cancelled_by_customer', 'cancelled_by_partner', 'cancelled_by_system'].includes(r.status);
          const fare = r.finalFare ?? r.estimatedFare;
          return (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-foreground">
                    #{r.id.slice(0, 8)}
                  </span>
                  <Chip size="sm" color={isActive ? 'accent' : 'default'} variant="soft">
                    {r.status.replace(/_/g, ' ').toUpperCase()}
                  </Chip>
                  {r.startPin && isActive ? (
                    <Chip size="sm" color="success" variant="soft">
                      Start PIN: {r.startPin}
                    </Chip>
                  ) : null}
                </div>
                <p className="text-xs text-muted">
                  {r.pickupAddress} → {r.dropoffAddress}
                </p>
                {fare !== null && fare !== undefined ? (
                  <p className="text-xs font-medium text-foreground">
                    Fare: {formatCurrency(Number(fare), r.currency || 'INR')}
                  </p>
                ) : null}
              </div>
              {isActive ? (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="danger"
                    onPress={async () => {
                      try {
                        await customerApi.post(`/rides/trips/${r.id}/safety-event`, {
                          eventType: 'sos',
                          notes: 'Customer triggered SOS from web dashboard',
                        });
                        appToast.danger('SOS Alert Sent', 'Safety team has been alerted immediately.');
                      } catch (err) {
                        appToast.danger('SOS failed', err instanceof Error ? err.message : 'Unable to send SOS');
                      }
                    }}
                  >
                    SOS
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      try {
                        await customerApi.post(`/rides/trips/${r.id}/cancel`, {
                          reason: 'Cancelled by customer',
                        });
                        appToast.info('Ride cancelled');
                        await loadRides();
                      } catch (err) {
                        appToast.danger('Cancel failed', err instanceof Error ? err.message : 'Unable to cancel');
                      }
                    }}
                  >
                    Cancel Ride
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
