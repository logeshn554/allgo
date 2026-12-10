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
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export default function CustomerAddressesScreen() {
  const { showToast } = useToast();
  const { identity } = useSession();
  const [addresses, setAddresses] = useState<CustomerAddressSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [label, setLabel] = useState('Home');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const defaultLat = identity?.customerProfile?.defaultLatitude ?? 11.0168;
  const defaultLng = identity?.customerProfile?.defaultLongitude ?? 76.9558;

  const loadAddresses = useCallback(async () => {
    try {
      const list = await mobileCustomerApi.request<CustomerAddressSummary[]>(
        '/customers/addresses',
      );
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
          <Text className="text-base font-bold text-foreground">Add New Address</Text>
          <Input value={label} onChangeText={setLabel} placeholder="Label (Home, Work, Other)" />
          <Input
            value={addressLine1}
            onChangeText={setAddressLine1}
            placeholder="Street address & landmark"
          />
          <View className="flex-row gap-2">
            <Input
              className="flex-1"
              value={city}
              onChangeText={setCity}
              placeholder="City"
            />
            <Input
              className="flex-1"
              value={postalCode}
              onChangeText={setPostalCode}
              placeholder="Postal Code"
              keyboardType="numeric"
            />
          </View>
          <Button
            className="rounded-full"
            isDisabled={submitting || !addressLine1.trim() || !city.trim()}
            onPress={async () => {
              setSubmitting(true);
              try {
                await mobileCustomerApi.request('/customers/addresses', {
                  method: 'POST',
                  body: JSON.stringify({
                    label: label.trim() || 'Home',
                    addressLine1: addressLine1.trim(),
                    city: city.trim(),
                    postalCode: postalCode.trim() || '641001',
                    latitude: defaultLat,
                    longitude: defaultLng,
                    isDefault: addresses.length === 0,
                  }),
                });
                setAddressLine1('');
                setCity('');
                setPostalCode('');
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
        <AddressPicker
          addresses={addresses}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      )}
    </ScrollView>
  );
}
