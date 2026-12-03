'use client';

import { useRouter } from 'next/navigation';
import { Card, Link } from '@heroui/react';
import {
  AuthCard,
  AuthFooter,
  AuthHeader,
  PhoneNumberForm,
  appToast,
  renderNextLink,
} from '@org/ui-web';
import { merchantAuthClient } from '../../../lib/auth';

export default function MerchantSignupPage() {
  const router = useRouter();

  return (
    <AuthCard>
      <AuthHeader
        title="Register your business"
        subtitle="Enter your mobile number to get started."
      />
      <Card.Content>
        <PhoneNumberForm
          submitLabel="Continue with Phone"
          onSubmit={async (phoneNumber) => {
            const res = await merchantAuthClient.phoneNumber.sendOtp({ phoneNumber });
            if (res.error) {
              throw new Error(res.error.message || 'Failed to send OTP');
            }
            appToast.info('Code sent', `Check ${phoneNumber} for your OTP.`);
            const params = new URLSearchParams({
              phone: phoneNumber,
              next: '/complete-profile',
            });
            router.push(`/verify-otp?${params.toString()}`);
          }}
        />
      </Card.Content>
      <AuthFooter>
        <span>
          Already registered?{' '}
          <Link href="/login" render={renderNextLink('/login')} className="text-xs font-medium">
            Sign in
          </Link>
        </span>
      </AuthFooter>
    </AuthCard>
  );
}
