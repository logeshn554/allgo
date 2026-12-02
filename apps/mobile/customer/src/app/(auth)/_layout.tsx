import { Stack } from 'expo-router';
import { useMobileStackScreenOptions } from '@org/ui-mobile';

export default function AuthLayout() {
  const stackScreenOptions = useMobileStackScreenOptions();

  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
    </Stack>
  );
}
