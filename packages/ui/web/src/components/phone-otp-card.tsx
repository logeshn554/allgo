'use client';

import { useState } from 'react';
import { Card } from '@heroui/react';
import { AuthCard, AuthHeader } from './auth/auth-layout';
import { OTPVerificationForm, PhoneNumberForm } from './auth/auth-forms';

export interface PhoneOtpCardProps {
  title: string;
  subtitle: string;
  onSendOtp: (phoneNumber: string) => Promise<void>;
  onVerifyOtp: (phoneNumber: string, code: string) => Promise<void>;
}

export function PhoneOtpCard({ title, subtitle, onSendOtp, onVerifyOtp }: PhoneOtpCardProps) {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');

  return (
    <AuthCard>
      <AuthHeader title={title} subtitle={subtitle} />
      <Card.Content>
        {step === 'phone' ? (
          <PhoneNumberForm
            initialPhone={phoneNumber}
            onSubmit={async (phone) => {
              await onSendOtp(phone);
              setPhoneNumber(phone);
              setStep('otp');
            }}
          />
        ) : (
          <OTPVerificationForm
            phoneNumber={phoneNumber}
            onVerify={(code) => onVerifyOtp(phoneNumber, code)}
            onResend={() => onSendOtp(phoneNumber)}
            onChangeNumber={() => setStep('phone')}
          />
        )}
      </Card.Content>
    </AuthCard>
  );
}
