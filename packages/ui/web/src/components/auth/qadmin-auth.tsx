'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import {
  Button,
  Card,
  Checkbox,
  FieldError,
  Form,
  InputGroup,
  Label,
  Link,
  Separator,
  TextField,
} from '@heroui/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Mail01Icon, SmartPhone01Icon, UserIcon } from '@hugeicons/core-free-icons';
import { AppButton } from '../buttons/app-button';
import { appToast } from '../feedback/app-feedback';
import { OtpInput, PasswordInput } from '../inputs/app-inputs';
import { AppAvatar } from '../tables/app-data-display';
import { ResendOTPButton } from './auth-forms';
import { AuthErrorMessage, AuthInfoAlert, AuthSuccessMessage } from './auth-layout';
import { renderNextLink } from './auth-phone-input';

export function normalizeStaffPhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s()-]/g, '');
  const digits = cleaned.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) {
    return digits;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  return `+${digits}`;
}

export function isValidStaffPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('@') || /[a-zA-Z]/.test(trimmed)) {
    return false;
  }
  const normalized = normalizeStaffPhone(trimmed);
  return /^\+[1-9]\d{7,14}$/.test(normalized);
}

export function isEmailIdentifier(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed.includes('@') || /[a-zA-Z]/.test(trimmed);
}

export function maskPhoneNumber(phone: string): string {
  const normalized = normalizeStaffPhone(phone);
  if (normalized.length <= 6) {
    return normalized;
  }
  const lastFour = normalized.slice(-4);
  const prefixMatch = normalized.match(/^(\+\d{1,3})/);
  const prefix = prefixMatch ? prefixMatch[1] : '+';
  const hiddenCount = Math.max(4, normalized.length - prefix.length - 4);
  return `${prefix} ${'•'.repeat(hiddenCount)}${lastFour}`;
}

function IdentifierPrefixIcon({ identifier }: { identifier: string }) {
  const emailMode = identifier.trim().length > 0 && isEmailIdentifier(identifier);
  const phoneReady = isValidStaffPhone(identifier);
  const icon = emailMode ? Mail01Icon : phoneReady ? SmartPhone01Icon : UserIcon;
  return <HugeiconsIcon icon={icon} size={16} strokeWidth={1.75} aria-hidden="true" />;
}

export function QAdminAuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground sm:px-6">
      <div className="flex w-full max-w-105 flex-col items-center gap-6">
        <header className="flex flex-col items-center gap-2 text-center">
          <Link
            href="/login"
            render={renderNextLink('/login')}
            className="flex items-center gap-2.5 text-foreground no-underline"
          >
            <AppAvatar
              name="AllGo QAdmin"
              fallback="AG"
              color="accent"
              size="sm"
              className="h-9 w-9 rounded-xl font-bold"
            />
            <span className="text-lg font-semibold tracking-tight">AllGo QAdmin</span>
          </Link>
          <p className="text-sm text-muted">Manage AllGo users and more... </p>
        </header>

        <main className="w-full">{children}</main>
      </div>
    </div>
  );
}

export interface QAdminLoginFormProps {
  forgotPasswordHref?: string;
  onEmailSubmit: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  onPhonePasswordSubmit: (
    phoneNumber: string,
    password: string,
    rememberMe?: boolean,
  ) => Promise<void>;
  onPhoneOtpSend: (phoneNumber: string) => Promise<void>;
  onPhoneOtpVerify: (phoneNumber: string, code: string) => Promise<void>;
}

export function QAdminLoginForm({
  forgotPasswordHref = '/forgot-password',
  onEmailSubmit,
  onPhonePasswordSubmit,
  onPhoneOtpSend,
  onPhoneOtpVerify,
}: QAdminLoginFormProps) {
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const phoneReady = isValidStaffPhone(identifier);

  async function handleCredentialsSubmit(e: FormEvent) {
    e.preventDefault();
    setIdentifierError(null);
    setPasswordError(null);
    setError(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      setIdentifierError('Enter your email or phone number.');
      return;
    }

    if (isEmailIdentifier(trimmed)) {
      const normalizedEmail = trimmed.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        setIdentifierError('Enter a valid email address.');
        return;
      }
      if (password.length < 8) {
        setPasswordError('Password must be at least 8 characters.');
        return;
      }

      setLoading(true);
      try {
        await onEmailSubmit(normalizedEmail, password, rememberMe);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Invalid email or password.';
        setError(msg);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!isValidStaffPhone(trimmed)) {
      setIdentifierError('Enter a valid staff phone number.');
      return;
    }
    if (password.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      return;
    }

    const normalizedPhone = normalizeStaffPhone(trimmed);
    setLoading(true);
    try {
      await onPhonePasswordSubmit(normalizedPhone, password, rememberMe);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid phone number or password.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleStartOtpFlow() {
    setIdentifierError(null);
    setPasswordError(null);
    setOtpError(null);
    setError(null);

    if (!isValidStaffPhone(identifier)) {
      setIdentifierError('Enter a valid staff phone number to receive an OTP.');
      return;
    }

    const normalizedPhone = normalizeStaffPhone(identifier);
    setOtpSending(true);
    try {
      await onPhoneOtpSend(normalizedPhone);
      setOtpPhone(normalizedPhone);
      setOtpCode('');
      setInfoMessage(
        `A 6-digit verification code was sent to ${maskPhoneNumber(normalizedPhone)}.`,
      );
      setStep('otp');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send verification code.';
      setError(msg);
    } finally {
      setOtpSending(false);
    }
  }

  async function handleOtpSubmit(e: FormEvent) {
    e.preventDefault();
    setOtpError(null);
    setError(null);

    const trimmedCode = otpCode.trim();
    if (trimmedCode.length !== 6) {
      setOtpError('Enter the complete 6-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      await onPhoneOtpVerify(otpPhone, trimmedCode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid or expired verification code.';
      setOtpError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="animate-auth-enter w-full rounded-2xl border-none! bg-surface p-2 shadow-none">
      <Card.Header className="flex flex-col gap-1 pb-2">
        <Card.Title className="text-xl font-semibold tracking-tight">
          {step === 'otp' ? 'Verify your phone' : 'Welcome back'}
        </Card.Title>
        <Card.Description className="text-sm text-muted">
          {step === 'otp'
            ? 'Enter the 6-digit verification code sent to your staff phone.'
            : 'Sign in to continue to your administration dashboard.'}
        </Card.Description>
      </Card.Header>

      <Card.Content>
        {step === 'otp' ? (
          <Form
            validationBehavior="aria"
            onSubmit={handleOtpSubmit}
            className="animate-auth-enter flex w-full flex-col gap-4"
          >
            <AuthErrorMessage message={error} />
            {infoMessage ? <AuthInfoAlert message={infoMessage} /> : null}

            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-secondary/70 px-3.5 py-2.5 text-xs">
              <span className="text-muted">Staff phone</span>
              <span className="font-semibold text-foreground tabular-nums">
                {maskPhoneNumber(otpPhone)}
              </span>
            </div>

            <div className="flex justify-center">
              <OtpInput
                label="Verification Code"
                value={otpCode}
                onChange={(val) => {
                  setOtpCode(val);
                  if (otpError) setOtpError(null);
                }}
                error={otpError}
                isDisabled={loading}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                isDisabled={loading}
                onPress={() => {
                  setStep('credentials');
                  setOtpCode('');
                  setOtpError(null);
                  setError(null);
                  setInfoMessage(null);
                }}
              >
                Change phone number
              </Button>
              <ResendOTPButton
                onResend={async () => {
                  await onPhoneOtpSend(otpPhone);
                  setInfoMessage(`A new 6-digit code was sent to ${maskPhoneNumber(otpPhone)}.`);
                  appToast.info('OTP resent', `Check ${maskPhoneNumber(otpPhone)} for your code.`);
                }}
              />
            </div>

            <AppButton
              type="submit"
              variant="primary"
              isLoading={loading}
              loadingText="Verifying..."
              isDisabled={otpCode.trim().length !== 6}
              className="w-full"
            >
              Verify &amp; Continue
            </AppButton>

            <div className="text-center">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                isDisabled={loading}
                onPress={() => {
                  setStep('credentials');
                  setOtpCode('');
                  setOtpError(null);
                  setError(null);
                  setInfoMessage(null);
                }}
              >
                Return to password sign in
              </Button>
            </div>
          </Form>
        ) : (
          <Form
            validationBehavior="aria"
            onSubmit={handleCredentialsSubmit}
            className="animate-auth-enter flex w-full flex-col gap-4"
          >
            <AuthErrorMessage message={error} />

            <TextField
              name="identifier"
              value={identifier}
              onChange={(val) => {
                setIdentifier(val);
                if (identifierError) setIdentifierError(null);
                if (error) setError(null);
              }}
              isRequired
              isInvalid={Boolean(identifierError)}
              isDisabled={loading || otpSending}
              className="w-full"
            >
              <Label>Email or Phone Number</Label>
              <InputGroup className="w-full">
                <InputGroup.Prefix className="pl-3 text-muted">
                  <IdentifierPrefixIcon identifier={identifier} />
                </InputGroup.Prefix>
                <InputGroup.Input
                  placeholder="Enter your email or phone number"
                  autoComplete="username"
                  inputMode={phoneReady ? 'tel' : 'email'}
                />
              </InputGroup>
              {identifierError ? <FieldError>{identifierError}</FieldError> : null}
            </TextField>

            <div className="flex flex-col gap-1.5">
              <PasswordInput
                value={password}
                placeholder="Enter your password"
                onChange={(val) => {
                  setPassword(val);
                  if (passwordError) setPasswordError(null);
                  if (error) setError(null);
                }}
                error={passwordError}
                isRequired
                isDisabled={loading || otpSending}
              />

              {phoneReady ? (
                <div className="animate-auth-enter flex items-center justify-end">
                  <AppButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    isLoading={otpSending}
                    loadingText="Sending OTP..."
                    isDisabled={loading}
                    onPress={() => void handleStartOtpFlow()}
                  >
                    Sign in with OTP
                  </AppButton>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Checkbox
                name="rememberMe"
                isSelected={rememberMe}
                onChange={setRememberMe}
                isDisabled={loading || otpSending}
              >
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  Remember me
                </Checkbox.Content>
              </Checkbox>
              {forgotPasswordHref ? (
                <Link
                  href={forgotPasswordHref}
                  render={renderNextLink(forgotPasswordHref)}
                  className="text-xs font-medium"
                >
                  Forgot password?
                </Link>
              ) : null}
            </div>

            <AppButton
              type="submit"
              variant="primary"
              isLoading={loading}
              loadingText="Signing in..."
              isDisabled={otpSending}
              className="w-full"
            >
              Sign In
            </AppButton>
          </Form>
        )}
      </Card.Content>
    </Card>
  );
}

export interface QAdminForgotPasswordFormProps {
  loginHref?: string;
  onReturnToLogin: () => void;
  onRequestEmailReset: (email: string) => Promise<void>;
  onRequestPhoneReset: (phoneNumber: string) => Promise<void>;
  onCompletePhoneReset: (phoneNumber: string, otp: string, newPassword: string) => Promise<void>;
}

export function QAdminForgotPasswordForm({
  loginHref = '/login',
  onReturnToLogin,
  onRequestEmailReset,
  onRequestPhoneReset,
  onCompletePhoneReset,
}: QAdminForgotPasswordFormProps) {
  const [step, setStep] = useState<'identifier' | 'email-sent' | 'phone-verify' | 'done'>(
    'identifier',
  );
  const [identifier, setIdentifier] = useState('');
  const [targetPhone, setTargetPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleIdentifierSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = identifier.trim();

    if (!trimmed) {
      setError('Enter your registered email or phone number.');
      return;
    }

    if (isEmailIdentifier(trimmed)) {
      const normalizedEmail = trimmed.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        setError('Enter a valid email address.');
        return;
      }

      setLoading(true);
      try {
        await onRequestEmailReset(normalizedEmail);
      } catch {
        // Never reveal whether an account exists
      } finally {
        setStep('email-sent');
        setLoading(false);
      }
      return;
    }

    if (!isValidStaffPhone(trimmed)) {
      setError('Enter a valid phone number.');
      return;
    }

    const normalizedPhone = normalizeStaffPhone(trimmed);
    setLoading(true);
    try {
      await onRequestPhoneReset(normalizedPhone);
    } catch {
      // Never reveal whether an account exists
    } finally {
      setTargetPhone(normalizedPhone);
      setStep('phone-verify');
      setLoading(false);
    }
  }

  async function handlePhoneResetSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedOtp = otp.trim();
    if (trimmedOtp.length !== 6) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await onCompletePhoneReset(targetPhone, trimmedOtp, newPassword);
      setStep('done');
      appToast.success('Password updated', 'Sign in with your new password.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify code or update password. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="animate-auth-enter w-full rounded-2xl border-none bg-surface p-2 shadow-none sm:p-3">
      <Card.Header className="flex flex-col gap-1 pb-2">
        <Card.Title className="text-xl font-semibold tracking-tight">
          {step === 'done'
            ? 'Password updated'
            : step === 'phone-verify'
              ? 'Verify & reset password'
              : 'Forgot password'}
        </Card.Title>
        <Card.Description className="text-sm text-muted">
          {step === 'done'
            ? 'Your administrator password has been reset.'
            : step === 'phone-verify'
              ? 'Enter the verification code and choose a new password.'
              : 'Enter your registered email or phone number.'}
        </Card.Description>
      </Card.Header>

      <Card.Content>
        {step === 'email-sent' ? (
          <div className="animate-auth-enter flex flex-col gap-4">
            <AuthSuccessMessage
              title="Recovery instructions sent"
              message="If an authorized administrator account matches that email, password reset instructions have been sent."
            />
            <AppButton
              type="button"
              variant="secondary"
              onPress={() => {
                setStep('identifier');
                setIdentifier('');
                setError(null);
              }}
              className="w-full"
            >
              Try another email or phone
            </AppButton>
          </div>
        ) : step === 'done' ? (
          <div className="animate-auth-enter flex flex-col gap-4">
            <AuthSuccessMessage
              title="Password reset complete"
              message="You can now sign in to AllGo QAdmin with your new password."
            />
            <AppButton type="button" variant="primary" onPress={onReturnToLogin} className="w-full">
              Back to Sign In
            </AppButton>
          </div>
        ) : step === 'phone-verify' ? (
          <Form
            validationBehavior="aria"
            onSubmit={handlePhoneResetSubmit}
            className="animate-auth-enter flex flex-col gap-4"
          >
            <AuthErrorMessage message={error} />
            <AuthInfoAlert
              message={`If an authorized administrator account matches ${maskPhoneNumber(targetPhone)}, a 6-digit code was sent.`}
            />
            <div className="flex justify-center">
              <OtpInput
                label="Verification Code"
                value={otp}
                onChange={setOtp}
                isDisabled={loading}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                isDisabled={loading}
                onPress={() => {
                  setStep('identifier');
                  setOtp('');
                  setError(null);
                }}
              >
                Change identifier
              </Button>
              <ResendOTPButton
                onResend={async () => {
                  try {
                    await onRequestPhoneReset(targetPhone);
                  } catch {
                    // Neutral resend behavior
                  }
                  appToast.info(
                    'Verification requested',
                    'If the number is authorized, a new code has been sent.',
                  );
                }}
              />
            </div>
            <Separator />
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
              Reset Password
            </AppButton>
          </Form>
        ) : (
          <Form
            validationBehavior="aria"
            onSubmit={handleIdentifierSubmit}
            className="animate-auth-enter flex flex-col gap-4"
          >
            <AuthErrorMessage message={error} />
            <TextField
              name="recoveryIdentifier"
              value={identifier}
              onChange={(val) => {
                setIdentifier(val);
                if (error) setError(null);
              }}
              isRequired
              isInvalid={Boolean(error)}
              isDisabled={loading}
              className="w-full"
            >
              <Label>Email or Phone Number</Label>
              <InputGroup className="w-full">
                <InputGroup.Prefix className="pl-3 text-muted">
                  <IdentifierPrefixIcon identifier={identifier} />
                </InputGroup.Prefix>
                <InputGroup.Input
                  placeholder="Enter your email or phone number"
                  autoComplete="username"
                  inputMode={isValidStaffPhone(identifier) ? 'tel' : 'email'}
                />
              </InputGroup>
            </TextField>
            <AppButton
              type="submit"
              variant="primary"
              isLoading={loading}
              loadingText="Continuing..."
              className="w-full"
            >
              Continue
            </AppButton>
          </Form>
        )}
      </Card.Content>

      <Card.Footer className="flex flex-col items-center gap-3 pt-3 text-center text-xs text-muted">
        <Separator />
        <Link href={loginHref} render={renderNextLink(loginHref)} className="text-xs font-medium">
          Back to Sign In
        </Link>
      </Card.Footer>
    </Card>
  );
}
