import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useRouter } from 'expo-router';
import { resolveIdentityRoute, type IdentityRouteState } from '@org/auth/client';
import { mobileCustomerApi, mobileCustomerAuthClient } from '../lib/auth';

function mapRouteStateToHref(state: IdentityRouteState): '/(auth)/login' | '/(auth)/register' | '/(tabs)/home' {
  switch (state) {
    case 'home':
      return '/(tabs)/home';
    case 'login':
      return '/(auth)/login';
    case 'onboarding':
    case 'pending_verification':
    case 'rejected':
    case 'suspended':
      return '/(auth)/register';
  }
}

export default function IndexScreen() {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const token = await mobileCustomerAuthClient.getToken();
        if (!token) {
          if (active) router.replace('/(auth)/login');
          return;
        }
        const identity = await mobileCustomerApi.getMe();
        const routeState = resolveIdentityRoute(identity, 'customer');
        if (active) {
          router.replace(mapRouteStateToHref(routeState));
        }
      } catch {
        if (active) {
          router.replace('/(auth)/login');
        }
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <View className="flex-1 items-center justify-center bg-background">
      <ActivityIndicator size="large" />
    </View>
  );
}
