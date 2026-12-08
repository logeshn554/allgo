import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { PhoneOtpForm, useToast } from '@org/ui-mobile';
import { mobileMerchantAuthClient } from '../../lib/auth';

export default function MerchantLoginScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  return (
    <View className="flex-1 justify-center gap-4 bg-background p-6">
      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">Merchant Sign In</Text>
        <Text className="text-sm text-muted">Enter your 10-digit mobile number to sign in.</Text>
      </View>
      <PhoneOtpForm
        isSubmitting={isSubmitting}
        onSendOtp={async (phoneNumber) => {
          setIsSubmitting(true);
          try {
            const res = await mobileMerchantAuthClient.phoneNumber.sendOtp({ phoneNumber });
            if (res.error) throw new Error(res.error.message || 'Failed to send OTP');
            showToast({ title: 'OTP Sent', description: `Check ${phoneNumber} for your code.` });
          } catch (err) {
            showToast({
              title: 'OTP Failed',
              description: err instanceof Error ? err.message : 'Failed to send OTP',
              tone: 'danger',
            });
          } finally {
            setIsSubmitting(false);
          }
        }}
        onVerifyOtp={async (phoneNumber, code) => {
          setIsSubmitting(true);
          try {
            const res = await mobileMerchantAuthClient.phoneNumber.verify({ phoneNumber, code });
            if (res.error) throw new Error(res.error.message || 'Invalid OTP');
            showToast({ title: 'Signed in', tone: 'success' });
            router.replace('/(tabs)/dashboard');
          } catch (err) {
            showToast({
              title: 'Verification Failed',
              description: err instanceof Error ? err.message : 'Invalid OTP',
              tone: 'danger',
            });
          } finally {
            setIsSubmitting(false);
          }
        }}
      />
    </View>
  );
}
