import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { resolveIdentityRoute } from '@org/auth/client';
import { BrandHeader, PhoneOtpForm, useToast } from '@org/ui-mobile';
import { mobileCustomerAuthClient } from '../../lib/auth';
import { useSession } from '../../store/session';

const DEMO_PHONE = '9876543210';
const DEMO_OTP = '123456';

export default function CustomerLoginScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { refreshIdentity } = useSession();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const verifyAndRoute = async (phoneNumber: string, code: string) => {
    const res = await mobileCustomerAuthClient.phoneNumber.verify({ phoneNumber, code });
    if (res.error) throw new Error(res.error.message || 'Invalid OTP');
    const identity = await refreshIdentity();
    const routeState = resolveIdentityRoute(identity, 'customer');
    if (routeState === 'login') {
      showToast({
        title: 'Access Denied',
        description: 'Unable to establish a customer session for this account.',
        tone: 'danger',
      });
      return;
    }
    showToast({ title: 'Signed in', tone: 'success' });
    if (routeState === 'home') {
      router.replace('/(tabs)/home');
    } else {
      router.replace('/(auth)/register');
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerClassName="flex-grow justify-center gap-5 p-6"
        keyboardShouldPersistTaps="handled"
      >
        <BrandHeader />
        <View className="gap-1">
          <Text className="text-2xl font-bold text-foreground">Welcome back</Text>
          <Text className="text-sm text-muted">Enter your 10-digit mobile number to sign in.</Text>
        </View>
        <PhoneOtpForm
          isSubmitting={isSubmitting}
          onSendOtp={async (phoneNumber) => {
            setIsSubmitting(true);
            try {
              const res = await mobileCustomerAuthClient.phoneNumber.sendOtp({ phoneNumber });
              if (res.error) throw new Error(res.error.message || 'Failed to send OTP');
              if (__DEV__ && phoneNumber === DEMO_PHONE) {
                await verifyAndRoute(phoneNumber, DEMO_OTP);
                return true;
              }
              showToast({ title: 'OTP Sent', description: `Check ${phoneNumber} for your code.` });
              return false;
            } catch (err) {
              showToast({
                title: 'OTP Failed',
                description: err instanceof Error ? err.message : 'Failed to send OTP',
                tone: 'danger',
              });
              throw err;
            } finally {
              setIsSubmitting(false);
            }
          }}
          onVerifyOtp={async (phoneNumber, code) => {
            setIsSubmitting(true);
            try {
              await verifyAndRoute(phoneNumber, code);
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
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
