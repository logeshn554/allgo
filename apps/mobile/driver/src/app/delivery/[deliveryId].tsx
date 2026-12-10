import { useState } from 'react';
import { Linking, Platform, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  DeliveryActionBar,
  NavigateButton,
  ProofOfDeliveryForm,
  useToast,
} from '@org/ui-mobile';
import { mobileDriverApi } from '../../lib/auth';

export default function DeliveryDetailScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>();
  const { showToast } = useToast();
  const [pickedUp, setPickedUp] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const openMaps = (destination: { latitude: number; longitude: number }) => {
    const coords = `${destination.latitude},${destination.longitude}`;
    const url = Platform.OS === 'ios' ? `maps:${coords}?q=Delivery` : `geo:${coords}?q=Delivery`;
    void Linking.openURL(url).catch(() => {
      showToast({ title: 'Unable to open maps', tone: 'danger' });
    });
  };

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-5 p-4 pb-8">
      <Text className="text-lg font-semibold text-foreground">
        Delivery #{deliveryId}
      </Text>

      <NavigateButton
        destination={{ latitude: 0, longitude: 0 }}
        label="Navigate"
        onPress={openMaps}
      />

      {!pickedUp ? (
        <View className="gap-3">
          <DeliveryActionBar
            primaryLabel="Confirm Pickup"
            isSubmitting={submitting}
            onPrimary={async () => {
              if (!deliveryId) return;
              setSubmitting(true);
              try {
                await mobileDriverApi.request(`/partners/deliveries/${deliveryId}/pickup`, {
                  method: 'POST',
                });
                setPickedUp(true);
                showToast({ title: 'Pickup confirmed', tone: 'success' });
              } catch (err) {
                showToast({
                  title: 'Pickup failed',
                  description: err instanceof Error ? err.message : 'Unable to confirm pickup',
                  tone: 'danger',
                });
              } finally {
                setSubmitting(false);
              }
            }}
          />
        </View>
      ) : (
        <ProofOfDeliveryForm
          isSubmitting={submitting}
          onSubmit={async (values) => {
            if (!deliveryId) return;
            setSubmitting(true);
            try {
              await mobileDriverApi.request(`/partners/deliveries/${deliveryId}/complete`, {
                method: 'POST',
                body: JSON.stringify(values),
              });
              showToast({ title: 'Delivery completed', tone: 'success' });
              router.replace('/(tabs)/home');
            } catch (err) {
              showToast({
                title: 'Completion failed',
                description: err instanceof Error ? err.message : 'Unable to complete delivery',
                tone: 'danger',
              });
            } finally {
              setSubmitting(false);
            }
          }}
        />
      )}
    </ScrollView>
  );
}
