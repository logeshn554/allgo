import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ApiClientError } from '@org/api-client';
import { resolveIdentityRoute, type IdentityRouteState } from '@org/auth/client';
import { useToast, VerificationStatusBanner } from '@org/ui-mobile';
import { Button } from 'heroui-native/button';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

export default function CustomerRegisterScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { refreshIdentity, signOut } = useSession();

  const [isLoading, setIsLoading] = useState(true);
  const [routeState, setRouteState] = useState<IdentityRouteState>('onboarding');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');

  useEffect(() => {
    let active = true;

    async function loadIdentity() {
      try {
        const identity = await mobileCustomerApi.getMe();
        const resolved = resolveIdentityRoute(identity, 'customer');
        if (!active) return;

        if (resolved === 'home') {
          router.replace('/(tabs)/home');
          return;
        }
        if (resolved === 'login') {
          router.replace('/(auth)/login');
          return;
        }
        if (identity.name && !displayName) {
          setDisplayName(identity.name);
        }
        setRouteState(resolved);
      } catch {
        if (active) {
          router.replace('/(auth)/login');
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    loadIdentity();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      router.replace('/(auth)/login');
    }
  };

  const handleOnboard = async () => {
    const trimmedName = displayName.trim();
    if (trimmedName.length < 2) {
      showToast({
        title: 'Invalid Name',
        description: 'Display name must be at least 2 characters.',
        tone: 'warning',
      });
      return;
    }

    const trimmedEmail = contactEmail.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      showToast({
        title: 'Invalid Email',
        description: 'Please enter a valid email address or leave it blank.',
        tone: 'warning',
      });
      return;
    }

    const trimmedAddress = addressLine1.trim();
    if (trimmedAddress && trimmedAddress.length < 3) {
      showToast({
        title: 'Invalid Address',
        description: 'Street address must be at least 3 characters (or leave blank).',
        tone: 'warning',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        displayName: trimmedName,
      };
      if (trimmedEmail) {
        payload.contactEmail = trimmedEmail;
      }
      if (trimmedAddress) {
        if (city.trim().length < 2 || stateName.trim().length < 2 || postalCode.trim().length < 3) {
          showToast({
            title: 'Incomplete Address',
            description: 'Enter city, state, and postal code for your default address.',
            tone: 'warning',
          });
          setIsSubmitting(false);
          return;
        }
        let lat = 0;
        let lng = 0;
        try {
          const q = `${trimmedAddress}, ${city.trim()}, ${stateName.trim()}, ${postalCode.trim()}`;
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
            { headers: { 'User-Agent': 'AllGoMobile/1.0' } },
          );
          if (geoRes.ok) {
            const rows = (await geoRes.json()) as Array<{ lat?: string; lon?: string }>;
            const parsedLat = Number(rows[0]?.lat);
            const parsedLng = Number(rows[0]?.lon);
            if (
              Number.isFinite(parsedLat) &&
              Number.isFinite(parsedLng) &&
              parsedLat !== 0 &&
              parsedLng !== 0
            ) {
              lat = parsedLat;
              lng = parsedLng;
            }
          }
        } catch {
          // fallback checked below
        }
        if (lat === 0 || lng === 0) {
          showToast({
            title: 'Location not resolved',
            description:
              'Could not geocode this address. Please check street, city, and postal code.',
            tone: 'warning',
          });
          setIsSubmitting(false);
          return;
        }
        payload.defaultAddress = {
          label: 'Home',
          addressLine1: trimmedAddress,
          city: city.trim(),
          state: stateName.trim(),
          postalCode: postalCode.trim(),
          latitude: lat,
          longitude: lng,
        };
      }

      await mobileCustomerApi.post('/customers/onboard', payload);
      const identity = await refreshIdentity();
      const nextRoute = resolveIdentityRoute(identity, 'customer');

      showToast({ title: 'Profile Completed', description: 'Welcome to Allgo', tone: 'success' });
      if (nextRoute === 'home') {
        router.replace('/(tabs)/home');
      } else {
        setRouteState(nextRoute);
      }
    } catch (err) {
      let description = err instanceof Error ? err.message : 'Could not complete onboarding';
      if (err instanceof ApiClientError && Array.isArray(err.details) && err.details.length > 0) {
        const first = err.details[0] as { path?: string; message?: string };
        if (first?.message) {
          description = first.path ? `${first.path}: ${first.message}` : first.message;
        }
      }
      showToast({
        title: 'Onboarding Failed',
        description,
        tone: 'danger',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (routeState === 'suspended' || routeState === 'rejected') {
    return (
      <View className="flex-1 justify-center gap-6 bg-background p-6">
        <VerificationStatusBanner
          status={routeState}
          reason={
            routeState === 'suspended'
              ? 'Your customer account is currently suspended. Please contact support.'
              : 'Your customer account could not be verified.'
          }
          actionLabel="Sign Out"
          onAction={handleSignOut}
        />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="flex-grow justify-center gap-5 p-6"
      keyboardShouldPersistTaps="handled"
    >
      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">Complete Your Profile</Text>
        <Text className="text-sm text-muted">
          Tell us a bit about yourself to start ordering and riding with Allgo.
        </Text>
      </View>

      <View className="gap-3">
        <View className="gap-1">
          <Text className="text-sm font-medium text-foreground">Display Name *</Text>
          <TextInput
            className="rounded-lg border border-border bg-surface px-3 py-2.5 text-foreground"
            placeholder="Your full name"
            value={displayName}
            onChangeText={setDisplayName}
            editable={!isSubmitting}
          />
        </View>

        <View className="gap-1">
          <Text className="text-sm font-medium text-foreground">Contact Email (Optional)</Text>
          <TextInput
            className="rounded-lg border border-border bg-surface px-3 py-2.5 text-foreground"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            value={contactEmail}
            onChangeText={setContactEmail}
            editable={!isSubmitting}
          />
        </View>

        <View className="mt-2 gap-1">
          <Text className="text-sm font-medium text-foreground">Default Address (Optional)</Text>
          <TextInput
            className="rounded-lg border border-border bg-surface px-3 py-2.5 text-foreground"
            placeholder="Street address"
            value={addressLine1}
            onChangeText={setAddressLine1}
            editable={!isSubmitting}
          />
        </View>

        {addressLine1.trim().length > 0 && (
          <View className="gap-3">
            <TextInput
              className="rounded-lg border border-border bg-surface px-3 py-2.5 text-foreground"
              placeholder="City"
              value={city}
              onChangeText={setCity}
              editable={!isSubmitting}
            />
            <View className="flex-row gap-3">
              <TextInput
                className="flex-1 rounded-lg border border-border bg-surface px-3 py-2.5 text-foreground"
                placeholder="State"
                value={stateName}
                onChangeText={setStateName}
                editable={!isSubmitting}
              />
              <TextInput
                className="flex-1 rounded-lg border border-border bg-surface px-3 py-2.5 text-foreground"
                placeholder="Postal Code"
                value={postalCode}
                onChangeText={setPostalCode}
                editable={!isSubmitting}
              />
            </View>
          </View>
        )}
      </View>

      <Button onPress={handleOnboard} isDisabled={isSubmitting || !displayName.trim()}>
        {isSubmitting ? 'Saving...' : 'Continue'}
      </Button>

      <Button variant="ghost" onPress={handleSignOut} isDisabled={isSubmitting}>
        Sign Out
      </Button>
    </ScrollView>
  );
}
