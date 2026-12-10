import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Button } from 'heroui-native';
import { useSession } from '../store/session';

export default function Index() {
  const { bootstrap } = useSession();
  const [target, setTarget] = useState<string | null>(null);
  const [retryable, setRetryable] = useState(false);

  const runBoot = useCallback(() => {
    setRetryable(false);
    setTarget(null);
    return bootstrap().then((res) => {
      if (res.target === 'retry') {
        setRetryable(true);
        return null;
      }
      if (res.crashRecoveryRoute) {
        setTarget(res.crashRecoveryRoute);
      } else if (res.target === 'home') {
        setTarget('/(tabs)/home');
      } else if (res.target === 'login') {
        setTarget('/(auth)/login');
      } else {
        setTarget('/(auth)/register');
      }
      return null;
    });
  }, [bootstrap]);

  useEffect(() => {
    let active = true;
    void runBoot().catch(() => {
      if (active) setRetryable(true);
    });
    return () => {
      active = false;
    };
  }, [runBoot]);

  if (retryable) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background p-6">
        <Text className="text-center text-base font-semibold text-foreground">
          Unable to reach AllGo servers
        </Text>
        <Text className="text-center text-xs text-muted">
          Your session is preserved. Check your connection and try again.
        </Text>
        <Button className="rounded-full" onPress={() => void runBoot()}>
          <Button.Label>Retry</Button.Label>
        </Button>
      </View>
    );
  }

  if (!target) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Redirect href={target as never} />;
}
