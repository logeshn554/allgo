'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, Link } from '@heroui/react';
import type { AuthenticatedIdentity } from '@org/types';
import {
  AuthCard,
  AuthFooter,
  AuthHeader,
  AuthLoadingState,
  OTPVerificationForm,
  appToast,
  renderNextLink,
} from '@org/ui-web';
import { driverApi, driverAuthClient } from '../../../lib/auth';

function DriverVerifyOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const phone = searchParams.get('phone') || '';
  const nextPath = searchParams.get('next');
  const safeNext =
    nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard';

  if (!phone) {
    return (
      <AuthCard>
        <AuthHeader
          title="Phone number required"
          subtitle="Start from Partner Sign In to request an OTP."
        />
        <AuthFooter>
          <Link href="/login" render={renderNextLink('/login')} className="text-xs font-medium">
            Go to Partner Sign In
          </Link>
        </AuthFooter>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <AuthHeader title="Verify your phone" subtitle="Enter the 6-digit code sent via SMS." />
      <Card.Content>
        <OTPVerificationForm
          phoneNumber={phone}
          onVerify={async (code) => {
            const res = await driverAuthClient.phoneNumber.verify({
              phoneNumber: phone,
              code,
            });
            if (res.error) {
              throw new Error(res.error.message || 'Invalid verification code');
            }
            const me = await driverApi.get<AuthenticatedIdentity>('/me');
            appToast.success('Phone verified');
            if (!me.mobilityPartner) {
              router.replace(
                safeNext === '/complete-profile' ? '/complete-profile' : '/partner-onboarding',
              );
              return;
            }
            if (me.mobilityPartner.verificationStatus !== 'approved') {
              router.replace('/document-verification');
              return;
            }
            router.replace(safeNext);
          }}
          onResend={async () => {
            const res = await driverAuthClient.phoneNumber.sendOtp({ phoneNumber: phone });
            if (res.error) {
              throw new Error(res.error.message || 'Failed to resend code');
            }
            appToast.info('Code resent', `A new code was sent to ${phone}`);
          }}
          onChangeNumber={() => router.push('/login')}
        />
      </Card.Content>
    </AuthCard>
  );
}

export default function DriverVerifyOtpPage() {
  return (
    <Suspense fallback={<AuthLoadingState />}>
      <DriverVerifyOtpContent />
    </Suspense>
  );
}
