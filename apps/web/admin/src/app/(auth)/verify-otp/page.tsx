'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, Link, Separator } from '@heroui/react';
import type { AuthenticatedIdentity } from '@org/types';
import {
  AuthLoadingState,
  OTPVerificationForm,
  appToast,
  maskPhoneNumber,
  renderNextLink,
} from '@org/ui-web';
import { adminApi, adminAuthClient } from '../../../lib/auth';

function AdminVerifyOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const phone = searchParams.get('phone') || '';
  const nextPath = searchParams.get('next');
  const safeNext =
    nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';

  if (!phone) {
    return (
      <Card className="animate-auth-enter w-full rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
        <Card.Header className="flex flex-col gap-1 pb-2">
          <Card.Title className="text-xl font-semibold tracking-tight">
            Phone number required
          </Card.Title>
          <Card.Description className="text-sm text-muted">
            Start from the QAdmin sign-in page to request a verification code.
          </Card.Description>
        </Card.Header>
        <Card.Footer className="flex flex-col items-center gap-3 pt-3 text-center text-xs text-muted">
          <Separator />
          <Link href="/login" render={renderNextLink('/login')} className="text-xs font-medium">
            Return to Sign In
          </Link>
        </Card.Footer>
      </Card>
    );
  }

  return (
    <Card className="animate-auth-enter w-full rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
      <Card.Header className="flex flex-col gap-1 pb-2">
        <Card.Title className="text-xl font-semibold tracking-tight">Verify your phone</Card.Title>
        <Card.Description className="text-sm text-muted">
          Enter the 6-digit OTP sent to your registered staff phone.
        </Card.Description>
      </Card.Header>
      <Card.Content>
        <OTPVerificationForm
          phoneNumber={maskPhoneNumber(phone)}
          onVerify={async (code) => {
            const res = await adminAuthClient.phoneNumber.verify({
              phoneNumber: phone,
              code,
            });
            if (res.error) {
              throw new Error(res.error.message || 'Invalid verification code');
            }
            const me = await adminApi.get<AuthenticatedIdentity>('/me');
            if (me.banned || !me.platformStaff || me.platformStaff.status !== 'active') {
              await adminAuthClient.signOut();
              router.replace('/forbidden');
              return;
            }
            appToast.success('Verified', 'Signed in to AllGo QAdmin');
            router.replace(safeNext);
          }}
          onResend={async () => {
            const res = await adminAuthClient.phoneNumber.sendOtp({ phoneNumber: phone });
            if (res.error) {
              throw new Error(res.error.message || 'Failed to resend code');
            }
            appToast.info('OTP resent', `A new code was sent to ${maskPhoneNumber(phone)}`);
          }}
          onChangeNumber={() => router.push('/login')}
        />
      </Card.Content>
    </Card>
  );
}

export default function AdminVerifyOtpPage() {
  return (
    <Suspense fallback={<AuthLoadingState />}>
      <AdminVerifyOtpContent />
    </Suspense>
  );
}
