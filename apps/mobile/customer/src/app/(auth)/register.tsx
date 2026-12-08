import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { PhoneOtpForm, useToast } from '@org/ui-mobile';
import { Button } from 'heroui-native/button';

export default function CustomerRegisterScreen() {
  const { showToast } = useToast();

  return (
    <View className="flex-1 justify-center gap-6 bg-background p-6">
      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">Create Customer Account</Text>
        <Text className="text-sm text-muted">
          Join Allgo for fast deliveries and rides
        </Text>
      </View>

      <PhoneOtpForm
        onSendOtp={(phone) => {
          showToast({ title: 'OTP Sent', description: `Verification code sent to ${phone}`, tone: 'info' });
        }}
        onVerifyOtp={(_phone, _code) => {
          showToast({ title: 'Account Created', description: 'Welcome to Allgo', tone: 'success' });
          router.replace('/(tabs)/home');
        }}
      />

      <Button variant="ghost" onPress={() => router.back()}>
        Back to Login
      </Button>
    </View>
  );
}
