import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useRouter } from 'expo-router';
import { resolveIdentityRoute } from '@org/auth/client';
import { mobileMerchantApi, mobileMerchantAuthClient } from '../lib/auth';

export default function IndexScreen() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      try {
        const token = await mobileMerchantAuthClient.getToken();
        if (!token) {
          if (!cancelled) router.replace('/(auth)/login');
          return;
        }

        const identity = await mobileMerchantApi.getMe();
        if (cancelled) return;

        const route = resolveIdentityRoute(identity, 'merchant');
        if (route === 'home') {
          router.replace('/(tabs)/dashboard');
        } else if (route === 'login') {
          router.replace('/(auth)/login');
        } else {
          router.replace('/(auth)/register');
        }
      } catch {
        if (!cancelled) {
          router.replace('/(auth)/login');
        }
      }
    }

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <View className="flex-1 items-center justify-center bg-background">
      <ActivityIndicator size="large" />
    </View>
  );
}
