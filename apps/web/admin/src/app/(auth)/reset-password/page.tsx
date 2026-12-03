'use client';

import { Suspense, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, Form, Link, Separator } from '@heroui/react';
import {
  AppButton,
  AuthErrorMessage,
  AuthLoadingState,
  AuthSuccessMessage,
  PasswordInput,
  appToast,
  renderNextLink,
} from '@org/ui-web';
import { adminAuthClient } from '../../../lib/auth';

function AdminResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      setError('Missing or invalid password reset token.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await adminAuthClient.resetPassword({
        newPassword,
        token,
      });
      if (res.error) {
        throw new Error(res.error.message || 'Failed to reset password');
      }
      setSucceeded(true);
      appToast.success('Password updated', 'Sign in with your new password.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="animate-auth-enter w-full rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
      <Card.Header className="flex flex-col gap-1 pb-2">
        <Card.Title className="text-xl font-semibold tracking-tight">Set new password</Card.Title>
        <Card.Description className="text-sm text-muted">
          Choose a strong new password for your AllGo QAdmin account.
        </Card.Description>
      </Card.Header>
      <Card.Content>
        {succeeded ? (
          <div className="animate-auth-enter flex flex-col gap-4">
            <AuthSuccessMessage
              title="Password updated"
              message="Your administrator password has been reset successfully."
            />
            <AppButton
              type="button"
              variant="primary"
              onPress={() => router.replace('/login')}
              className="w-full"
            >
              Return to Sign In
            </AppButton>
          </div>
        ) : (
          <Form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <AuthErrorMessage message={error} />
            <PasswordInput
              name="newPassword"
              label="New Password"
              autoComplete="new-password"
              placeholder="Enter new password"
              isRequired
              isDisabled={loading}
              value={newPassword}
              onChange={setNewPassword}
            />
            <PasswordInput
              name="confirmPassword"
              label="Confirm Password"
              autoComplete="new-password"
              placeholder="Confirm new password"
              isRequired
              isDisabled={loading}
              value={confirmPassword}
              onChange={setConfirmPassword}
            />
            <AppButton
              type="submit"
              variant="primary"
              isLoading={loading}
              loadingText="Updating password..."
              className="w-full"
            >
              Update Password
            </AppButton>
          </Form>
        )}
      </Card.Content>
      <Card.Footer className="flex flex-col items-center gap-3 pt-3 text-center text-xs text-muted">
        <Separator />
        <Link href="/login" render={renderNextLink('/login')} className="text-xs font-medium">
          Back to Sign In
        </Link>
      </Card.Footer>
    </Card>
  );
}

export default function AdminResetPasswordPage() {
  return (
    <Suspense fallback={<AuthLoadingState />}>
      <AdminResetPasswordContent />
    </Suspense>
  );
}
