'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, Link } from '@heroui/react';
import {
  AuthCard,
  AuthFooter,
  AuthHeader,
  AuthLoadingState,
  PhoneNumberForm,
  appToast,
  renderNextLink,
} from '@org/ui-web';
import { merchantAuthClient } from '../../../lib/auth';

function MerchantLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');
  const safeNext =
    nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard';

  return (
    <AuthCard>
      <AuthHeader title="Welcome back" subtitle="Enter your mobile number to sign in." />
      <Card.Content>
        <PhoneNumberForm
          onSubmit={async (phoneNumber) => {
            const res = await merchantAuthClient.phoneNumber.sendOtp({ phoneNumber });
            if (res.error) {
              throw new Error(res.error.message || 'Failed to send OTP');
            }
            appToast.info('Code sent', `Check ${phoneNumber} for your OTP.`);
            const params = new URLSearchParams({ phone: phoneNumber, next: safeNext });
            router.push(`/verify-otp?${params.toString()}`);
          }}
        />
      </Card.Content>
      <AuthFooter>
        <span>
          New merchant or home kitchen?{' '}
          <Link href="/signup" render={renderNextLink('/signup')} className="text-xs font-medium">
            Register your business
          </Link>
        </span>
      </AuthFooter>
    </AuthCard>
  );
}

export default function MerchantLoginPage() {
  return (
    <Suspense fallback={<AuthLoadingState />}>
      <MerchantLoginContent />
    </Suspense>
  );
}
