'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { AuthenticatedIdentity } from '@org/types';
import { AuthLoadingState, QAdminLoginForm, appToast } from '@org/ui-web';
import { adminApi, adminAuthClient } from '../../../lib/auth';

function AdminLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');
  const safeNext =
    nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';

  async function finalizeAdminSession() {
    const me = await adminApi.get<AuthenticatedIdentity>('/me');
    if (me.banned || !me.platformStaff || me.platformStaff.status !== 'active') {
      await adminAuthClient.signOut();
      router.replace('/forbidden');
      return;
    }
    appToast.success('Signed in', 'Welcome to AllGo QAdmin');
    router.replace(safeNext);
  }

  return (
    <QAdminLoginForm
      forgotPasswordHref="/forgot-password"
      onEmailSubmit={async (email, password, rememberMe = true) => {
        const res = await adminAuthClient.signIn.email({ email, password, rememberMe });
        if (res.error) {
          throw new Error(res.error.message || 'Invalid work email or password.');
        }
        await finalizeAdminSession();
      }}
      onPhonePasswordSubmit={async (phoneNumber, password, rememberMe = true) => {
        const res = await adminAuthClient.signIn.phoneNumber({
          phoneNumber,
          password,
          rememberMe,
        });
        if (res.error) {
          throw new Error(res.error.message || 'Invalid phone number or password.');
        }
        await finalizeAdminSession();
      }}
      onPhoneOtpSend={async (phoneNumber) => {
        const res = await adminAuthClient.phoneNumber.sendOtp({ phoneNumber });
        if (res.error) {
          throw new Error(res.error.message || 'Unable to send verification code.');
        }
        appToast.info('Verification code sent', 'Check your registered staff phone for the OTP.');
      }}
      onPhoneOtpVerify={async (phoneNumber, code) => {
        const res = await adminAuthClient.phoneNumber.verify({ phoneNumber, code });
        if (res.error) {
          throw new Error(res.error.message || 'Invalid verification code.');
        }
        await finalizeAdminSession();
      }}
    />
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<AuthLoadingState />}>
      <AdminLoginContent />
    </Suspense>
  );
}
