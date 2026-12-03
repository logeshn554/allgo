'use client';

import { useRouter } from 'next/navigation';
import { QAdminForgotPasswordForm } from '@org/ui-web';
import { adminAuthClient } from '../../../lib/auth';

export default function AdminForgotPasswordPage() {
  const router = useRouter();

  return (
    <QAdminForgotPasswordForm
      loginHref="/login"
      onReturnToLogin={() => router.replace('/login')}
      onRequestEmailReset={async (email) => {
        const redirectTo =
          typeof window !== 'undefined'
            ? `${window.location.origin}/reset-password`
            : '/reset-password';
        await adminAuthClient.requestPasswordReset({
          email,
          redirectTo,
        });
      }}
      onRequestPhoneReset={async (phoneNumber) => {
        await adminAuthClient.phoneNumber.requestPasswordReset({
          phoneNumber,
        });
      }}
      onCompletePhoneReset={async (phoneNumber, otp, newPassword) => {
        const res = await adminAuthClient.phoneNumber.resetPassword({
          phoneNumber,
          otp,
          newPassword,
        });
        if (res.error) {
          throw new Error(res.error.message || 'Unable to verify code or reset password.');
        }
      }}
    />
  );
}
