import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from 'heroui-native/button';
import { OtpInput } from './otp-input';
import { PhoneField } from './phone-field';

export interface PhoneOtpFormProps {
  onSendOtp: (phone: string) => Promise<void> | void;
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

      <PhoneField value={phone} onChangeText={setPhone} />
      {otpSent ? <OtpInput value={code} onChangeText={setCode} /> : null}

      <Button
        className="rounded-full"
        isDisabled={isSubmitting || phone.length !== 10 || (otpSent && code.length < 6)}
        onPress={() => (otpSent ? onVerifyOtp(phone, code) : (setOtpSent(true), onSendOtp(phone)))}
      >
        {isSubmitting ? 'Please wait...' : otpSent ? 'Verify & Continue →' : 'Continue →'}
      </Button>
    </View>
  );
}
