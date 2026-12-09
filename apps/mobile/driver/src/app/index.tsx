import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useRouter } from 'expo-router';
import { resolveIdentityRoute } from '@org/auth/client';
import { mobileDriverApi, mobileDriverAuthClient } from '../lib/auth';

export default function IndexScreen() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await mobileDriverAuthClient.getToken();
        if (!token) {
          if (active) router.replace('/(auth)/login');
          return;
        }
        const identity = await mobileDriverApi.getMe();
        if (!active) return;
        const route = resolveIdentityRoute(identity, 'driver');
        if (route === 'home') {
          router.replace('/(tabs)/home');
        } else if (route === 'login') {
          router.replace('/(auth)/login');
        } else {
          router.replace('/(auth)/register');
        }
      } catch {
        if (active) router.replace('/(auth)/login');
      }
    })();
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
