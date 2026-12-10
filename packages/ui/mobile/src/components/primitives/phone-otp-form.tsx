import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from 'heroui-native/button';
import { OtpInput } from './otp-input';
import { PhoneField } from './phone-field';

export interface PhoneOtpFormProps {
  onSendOtp: (phone: string) => Promise<boolean | void> | boolean | void;
  onVerifyOtp: (phone: string, code: string) => Promise<void> | void;
  isSubmitting?: boolean;
}

export function PhoneOtpForm({
  onSendOtp,
  onVerifyOtp,
  isSubmitting = false,
}: PhoneOtpFormProps) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const handleSendOtp = async () => {
    try {
      const handled = await onSendOtp(phone);
      if (handled !== true) {
        setOtpSent(true);
      }
    } catch {
      // Keep user on phone entry step when sendOtp fails
    }
  };

  const handleVerifyOtp = async () => {
    await onVerifyOtp(phone, code);
  };

  return (
    <View className="gap-4 rounded-3xl border border-border bg-surface p-5 shadow-sm">
      <View className="gap-0.5">
        <Text className="text-lg font-extrabold text-foreground">
          {otpSent ? 'Enter verification code' : 'Enter your phone number'}
        </Text>
        <Text className="text-xs text-muted">
          {otpSent ? `We sent a 6-digit code to +91 ${phone}` : 'Get started in seconds'}
        </Text>
      </View>

      <PhoneField
        value={phone}
        onChangeText={(next) => {
          setPhone(next);
          if (otpSent) {
            setOtpSent(false);
            setCode('');
          }
        }}
      />

      {otpSent ? (
        <View className="gap-2">
          <OtpInput value={code} onChangeText={setCode} />
          <View className="flex-row items-center justify-between pt-1">
            <Pressable
              disabled={isSubmitting}
              onPress={() => {
                setOtpSent(false);
                setCode('');
              }}
            >
              <Text className="text-xs font-semibold text-accent">Change number</Text>
            </Pressable>
            <Pressable disabled={isSubmitting} onPress={() => void handleSendOtp()}>
              <Text className="text-xs font-semibold text-accent">Resend OTP</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Button
        className="rounded-full"
        isDisabled={isSubmitting || phone.length !== 10 || (otpSent && code.length < 6)}
        onPress={() => void (otpSent ? handleVerifyOtp() : handleSendOtp())}
      >
        {isSubmitting ? 'Please wait...' : otpSent ? 'Verify & Continue →' : 'Continue →'}
      </Button>
    </View>
  );
}
