import { useState } from 'react';
import { View } from 'react-native';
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
    <View className="gap-4">
      <PhoneField value={phone} onChangeText={setPhone} />
      {otpSent ? <OtpInput value={code} onChangeText={setCode} /> : null}
      <Button
        isDisabled={isSubmitting || phone.length !== 10 || (otpSent && code.length < 6)}
        onPress={() => (otpSent ? onVerifyOtp(phone, code) : (setOtpSent(true), onSendOtp(phone)))}
      >
        {otpSent ? 'Verify OTP' : 'Send Verification Code'}
      </Button>
    </View>
  );
}
