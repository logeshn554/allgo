import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useSession } from '../store/session';

export default function Index() {
  const { bootstrap } = useSession();
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void bootstrap().then((res) => {
      if (!active) return;
      if (res.crashRecoveryRoute) {
        setTarget(res.crashRecoveryRoute);
      } else if (res.target === 'home') {
        setTarget('/(tabs)/home');
      } else if (res.target === 'login') {
        setTarget('/(auth)/login');
      } else {
        setTarget('/(auth)/register');
      }
    });
    return () => {
      active = false;
    };
  }, [bootstrap]);

  if (!target) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Redirect href={target as never} />;
}
