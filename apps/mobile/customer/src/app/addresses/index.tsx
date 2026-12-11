import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button, Card, Input } from 'heroui-native';
import { AddressPicker, AppEmptyState, BrandHeader, useToast } from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

interface CustomerAddressSummary {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  state?: string | null;
  postalCode?: string | null;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

async function geocodeAddress(query: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
      { headers: { 'User-Agent': 'AllGoMobile/1.0' } },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const lat = Number(rows[0]?.lat);
    const lng = Number(rows[0]?.lon);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
    return null;
  } catch {
    return null;
  }
}

export default function CustomerAddressesScreen() {
  const { showToast } = useToast();
  const { identity } = useSession();
  const [addresses, setAddresses] = useState<CustomerAddressSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [label, setLabel] = useState('Home');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const loadAddresses = useCallback(async () => {
    try {
      const list =
        await mobileCustomerApi.request<CustomerAddressSummary[]>('/customers/addresses');
      setAddresses(list);
      const def = list.find((a) => a.isDefault) ?? list[0];
      if (def) setSelectedId(def.id);
    } catch (err) {
      showToast({
        title: 'Unable to load addresses',
        description: err instanceof Error ? err.message : 'Please try again',
        tone: 'danger',
      });
    }
  }, [showToast]);

  useEffect(() => {
    setLoading(true);
    void loadAddresses().finally(() => setLoading(false));
  }, [loadAddresses]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-10"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadAddresses();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader subtitle="SAVED DELIVERY ADDRESSES" />

      <Card className="rounded-3xl border border-border bg-surface p-4">
        <View className="gap-3">
          <Text className="text-base font-bold text-foreground">
            {editingId ? 'Edit Address' : 'Add New Address'}
          </Text>
          <Input value={label} onChangeText={setLabel} placeholder="Label (Home, Work, Other)" />
          <Input
            value={addressLine1}
            onChangeText={setAddressLine1}
            placeholder="Street address & landmark"
          />
          <View className="flex-row gap-2">
            <Input className="flex-1" value={city} onChangeText={setCity} placeholder="City" />
            <Input
              className="flex-1"
              value={stateName}
              onChangeText={setStateName}
              placeholder="State"
            />
          </View>
          <Input
            value={postalCode}
            onChangeText={setPostalCode}
            placeholder="Postal Code"
            keyboardType="numeric"
          />
          <View className="flex-row gap-2">
            <Input
              className="flex-1"
              value={latitude}
              onChangeText={setLatitude}
              placeholder="Latitude (optional)"
              keyboardType="numeric"
            />
            <Input
              className="flex-1"
              value={longitude}
              onChangeText={setLongitude}
              placeholder="Longitude (optional)"
              keyboardType="numeric"
            />
          </View>
          <Button
            className="rounded-full"
            isDisabled={
              submitting ||
              addressLine1.trim().length < 3 ||
              city.trim().length < 2 ||
              stateName.trim().length < 2 ||
              postalCode.trim().length < 3
            }
            onPress={async () => {
              setSubmitting(true);
              try {
                let lat = Number(latitude);
                let lng = Number(longitude);
                if (
                  !latitude.trim() ||
                  !longitude.trim() ||
                  !Number.isFinite(lat) ||
                  !Number.isFinite(lng)
                ) {
                  const geo = await geocodeAddress(
                    `${addressLine1.trim()}, ${city.trim()}, ${stateName.trim()}, ${postalCode.trim()}`,
                  );
                  if (geo) {
                    lat = geo.lat;
                    lng = geo.lng;
                  } else if (
                    identity?.customerProfile &&
                    identity.customerProfile.defaultLatitude !== null &&
                    identity.customerProfile.defaultLatitude !== undefined &&
                    identity.customerProfile.defaultLatitude !== 0 &&
                    identity.customerProfile.defaultLongitude !== null &&
                    identity.customerProfile.defaultLongitude !== undefined &&
                    identity.customerProfile.defaultLongitude !== 0
                  ) {
                    lat = identity.customerProfile.defaultLatitude;
                    lng = identity.customerProfile.defaultLongitude;
                  } else {
                    throw new Error('Could not resolve coordinates. Enter latitude & longitude.');
                  }
                }

                if (editingId) {
                  await mobileCustomerApi.request(`/customers/addresses/${editingId}`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                      label: label.trim() || 'Home',
                      addressLine1: addressLine1.trim(),
                      city: city.trim(),
                      state: stateName.trim(),
                      postalCode: postalCode.trim(),
                      latitude: lat,
                      longitude: lng,
                    }),
                  });
                  setEditingId(null);
                } else {
                  await mobileCustomerApi.request('/customers/addresses', {
                    method: 'POST',
                    body: JSON.stringify({
                      label: label.trim() || 'Home',
                      addressLine1: addressLine1.trim(),
                      city: city.trim(),
                      state: stateName.trim(),
                      postalCode: postalCode.trim(),
                      latitude: lat,
                      longitude: lng,
                      isDefault: addresses.length === 0,
                    }),
                  });
                }
                setAddressLine1('');
                setCity('');
                setStateName('');
                setPostalCode('');
                setLatitude('');
                setLongitude('');
                showToast({ title: 'Address saved', tone: 'success' });
                await loadAddresses();
              } catch (err) {
                showToast({
                  title: 'Save failed',
                  description: err instanceof Error ? err.message : 'Unable to save address',
                  tone: 'danger',
                });
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <Button.Label>{submitting ? 'Saving...' : 'Save Address'}</Button.Label>
          </Button>
        </View>
      </Card>

      <Text className="text-base font-bold text-foreground">Your Addresses</Text>
      {addresses.length === 0 ? (
        <AppEmptyState
          title="No saved addresses"
          description="Add a delivery address above for faster checkout."
        />
      ) : (
        <View className="gap-3">
          <AddressPicker addresses={addresses} selectedId={selectedId} onSelect={setSelectedId} />
          {addresses.map((addr) => (
            <View
              key={addr.id}
              className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-3 py-2"
            >
              <Text className="text-xs font-medium text-foreground">
                {addr.label} {addr.isDefault ? '(Default)' : ''}
              </Text>
              <View className="flex-row gap-2">
                {!addr.isDefault ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      try {
                        await mobileCustomerApi.request(`/customers/addresses/${addr.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isDefault: true }),
                        });
                        showToast({ title: 'Default address updated', tone: 'success' });
                        await loadAddresses();
                      } catch (err) {
                        showToast({
                          title: 'Update failed',
                          description: err instanceof Error ? err.message : 'Unable to set default',
                          tone: 'danger',
                        });
                      }
                    }}
                  >
                    <Button.Label>Set Default</Button.Label>
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setEditingId(addr.id);
                    setLabel(addr.label);
                    setAddressLine1(addr.addressLine1);
                    setCity(addr.city);
                    setStateName(addr.state ?? '');
                    setPostalCode(addr.postalCode ?? '');
                    setLatitude(String(addr.latitude));
                    setLongitude(String(addr.longitude));
                  }}
                >
                  <Button.Label>Edit</Button.Label>
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onPress={async () => {
                    try {
                      await mobileCustomerApi.request(`/customers/addresses/${addr.id}`, {
                        method: 'DELETE',
                      });
                      if (editingId === addr.id) setEditingId(null);
                      showToast({ title: 'Address deleted', tone: 'info' });
                      await loadAddresses();
                    } catch (err) {
                      showToast({
                        title: 'Delete failed',
                        description: err instanceof Error ? err.message : 'Unable to delete address',
                        tone: 'danger',
                      });
                    }
                  }}
                >
                  <Button.Label>Delete</Button.Label>
                </Button>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
