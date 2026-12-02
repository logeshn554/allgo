'use client';

import { Alert, Button, Card, Chip, Form, Input, Label, TextField } from '@heroui/react';
import { sanitizeApiErrorMessage } from '@org/api-client';
import type { AppId, AuthUser, EffectiveAppAuthPolicy, TokenPair } from '@org/types';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

export interface AuthSuccessPayload {
  user: AuthUser;
  tokens: TokenPair;
}

interface LookupResponse {
  exists: boolean;
  identifierType: 'email' | 'phone';
  normalizedIdentifier: string;
  allowSelfSignup: boolean;
  hasPassword: boolean;
  availableMethods: {
    password: boolean;
    emailOtp: boolean;
    phoneOtp: boolean;
  };
}

type AuthStep = 'identifier' | 'password' | 'otp' | 'signup';

export interface PolicyAuthPanelProps {
  appId: AppId;
  title: string;
  subtitle?: string;
  brandInitial?: string;
  mode?: 'login' | 'signup';
  switchModeHref?: string;
  apiBaseUrl?: string;
  onSuccess?: (payload: AuthSuccessPayload) => void;
}

export function PolicyAuthPanel({
  appId,
  title,
  subtitle,
  brandInitial = 'A',
  mode = 'login',
  switchModeHref,
  apiBaseUrl = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3333',
  onSuccess,
}: PolicyAuthPanelProps) {
  const [policy, setPolicy] = useState<EffectiveAppAuthPolicy | null>(null);
  const [step, setStep] = useState<AuthStep>('identifier');
  const [identifier, setIdentifier] = useState('');
  const [identifierType, setIdentifierType] = useState<'email' | 'phone'>('email');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadPolicy = useCallback(async () => {
    setPolicyError(null);
    try {
      const res = await fetch(
        `${apiBaseUrl}/api/v1/auth/policy?appId=${encodeURIComponent(appId)}`,
      );
      if (!res.ok) {
        setPolicyError(`Authentication service returned HTTP ${res.status}`);
        return;
      }
      setPolicy((await res.json()) as EffectiveAppAuthPolicy);
    } catch {
      setPolicyError('Unable to connect to authentication service.');
    }
  }, [apiBaseUrl, appId]);

  useEffect(() => {
    void loadPolicy();
  }, [loadPolicy]);

  function persistSession(payload: AuthSuccessPayload) {
    try {
      window.localStorage.setItem(`allgo_${appId}_auth`, JSON.stringify(payload));
    } catch {
      // Storage may be unavailable in restricted contexts
    }
    onSuccess?.(payload);
  }

  async function requestOtp(target: string, channel: 'phone' | 'email') {
    const res = await fetch(`${apiBaseUrl}/api/v1/auth/otp/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-allgo-app': appId },
      body: JSON.stringify({ target, channel, appId }),
    });
    const body = (await res.json().catch(() => ({}))) as { message?: unknown };
    if (!res.ok) {
      throw new Error(sanitizeApiErrorMessage(body.message, res.status, 'Failed to send OTP'));
    }
    setOtpCode('');
    setStatusMessage(`Verification code sent to ${target}.`);
    setStep('otp');
  }

  async function handleIdentifierSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = identifier.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const res = await fetch(`${apiBaseUrl}/api/v1/auth/lookup`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-allgo-app': appId },
        body: JSON.stringify({ identifier: trimmed, appId }),
      });
      const body = (await res.json().catch(() => ({}))) as Partial<LookupResponse> & {
        message?: unknown;
      };
      if (!res.ok || !body.identifierType || !body.normalizedIdentifier || !body.availableMethods) {
        throw new Error(sanitizeApiErrorMessage(body.message, res.status, 'Unable to continue'));
      }

      setIdentifier(body.normalizedIdentifier);
      setIdentifierType(body.identifierType);

      if (body.identifierType === 'phone') {
        if (!body.availableMethods.phoneOtp) {
          throw new Error('Phone sign-in is not enabled for this application.');
        }
        await requestOtp(body.normalizedIdentifier, 'phone');
        return;
      }

      if (
        mode === 'signup' ||
        (!body.exists && body.allowSelfSignup && body.availableMethods.password)
      ) {
        if (!body.allowSelfSignup) {
          throw new Error('Self-registration is disabled for this application.');
        }
        setStep(body.availableMethods.password ? 'signup' : 'otp');
        if (!body.availableMethods.password && body.availableMethods.emailOtp) {
          await requestOtp(body.normalizedIdentifier, 'email');
        }
        return;
      }

      if (body.availableMethods.password) {
        setStep('password');
        return;
      }

      if (body.availableMethods.emailOtp) {
        await requestOtp(body.normalizedIdentifier, 'email');
        return;
      }

      throw new Error('Email sign-in is not available for this application.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to continue');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePasswordLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-allgo-app': appId },
        body: JSON.stringify({ email: identifier, password }),
      });
      const body = (await res.json().catch(() => ({}))) as Partial<AuthSuccessPayload> & {
        message?: unknown;
      };
      if (!res.ok || !body.user || !body.tokens) {
        throw new Error(sanitizeApiErrorMessage(body.message, res.status, 'Invalid credentials'));
      }
      setStatusMessage('Signed in successfully.');
      persistSession({ user: body.user, tokens: body.tokens });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Invalid credentials');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-allgo-app': appId },
        body: JSON.stringify({ email: identifier, password, name: fullName }),
      });
      const body = (await res.json().catch(() => ({}))) as Partial<AuthSuccessPayload> & {
        message?: unknown;
      };
      if (!res.ok || !body.user || !body.tokens) {
        throw new Error(sanitizeApiErrorMessage(body.message, res.status, 'Registration failed'));
      }
      setStatusMessage('Account created successfully.');
      persistSession({ user: body.user, tokens: body.tokens });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/v1/auth/otp/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-allgo-app': appId },
        body: JSON.stringify({
          target: identifier,
          channel: identifierType,
          code: otpCode,
          ...(fullName.trim() ? { name: fullName.trim() } : {}),
          appId,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as Partial<AuthSuccessPayload> & {
        message?: unknown;
      };
      if (!res.ok || !body.user || !body.tokens) {
        throw new Error(sanitizeApiErrorMessage(body.message, res.status, 'Invalid OTP code'));
      }
      setStatusMessage('Signed in via OTP.');
      persistSession({ user: body.user, tokens: body.tokens });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'OTP verification failed');
    } finally {
      setSubmitting(false);
    }
  }

  const phoneOnly = Boolean(policy?.phoneEnabled && !policy?.emailEnabled);
  const emailOnly = Boolean(policy?.emailEnabled && !policy?.phoneEnabled);
  const identifierLabel = phoneOnly
    ? 'Mobile Number'
    : emailOnly
      ? 'Email Address'
      : 'Mobile Number or Email';

  const allowSwitch = Boolean(switchModeHref) && (policy?.allowSelfSignup ?? true);
  const dynamicSubtitle =
    subtitle ??
    (mode === 'signup'
      ? 'Enter your mobile number or email to get started'
      : 'Enter your mobile number or email to sign in');

  const stepLabel =
    step === 'otp'
      ? 'Verification Code'
      : step === 'signup'
        ? 'Create Account'
        : step === 'password'
          ? 'Password Sign In'
          : null;

  return (
    <Card className="mx-auto w-full max-w-md rounded-2xl">
      <Card.Header className="items-center text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-accent text-xl font-bold text-accent-foreground shadow-sm">
          {brandInitial}
        </div>
        {stepLabel ? (
          <div className="pt-1">
            <Chip color="default">{stepLabel}</Chip>
          </div>
        ) : null}
        <Card.Title className="text-xl font-bold tracking-tight">{title}</Card.Title>
        <Card.Description className="text-xs sm:text-sm">{dynamicSubtitle}</Card.Description>
      </Card.Header>

      <Card.Content className="flex flex-col gap-4">
        {policyError ? (
          <Alert status="warning">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>{policyError}</Alert.Title>
              <Alert.Description>
                <Button variant="outline" size="sm" className="mt-2" onPress={loadPolicy}>
                  Retry Connection
                </Button>
              </Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}

        {errorMessage ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>{errorMessage}</Alert.Title>
            </Alert.Content>
          </Alert>
        ) : null}

        {statusMessage ? (
          <Alert status="success">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>{statusMessage}</Alert.Title>
            </Alert.Content>
          </Alert>
        ) : null}

        {step === 'identifier' ? (
          <>
            <Form className="flex flex-col gap-4" onSubmit={handleIdentifierSubmit}>
              <TextField isRequired value={identifier} onChange={setIdentifier} fullWidth>
                <Label>{identifierLabel}</Label>
                <Input type={phoneOnly ? 'tel' : 'text'} fullWidth />
              </TextField>
              <Button type="submit" variant="primary" fullWidth isDisabled={submitting}>
                {submitting
                  ? 'Checking...'
                  : policy?.otpEnabled && !policy?.emailPasswordEnabled
                    ? 'Send OTP'
                    : 'Continue'}
              </Button>
            </Form>

            {allowSwitch && switchModeHref ? (
              <div className="border-t border-default pt-4 text-center">
                <Link href={switchModeHref}>
                  <Button variant="ghost" size="sm">
                    {mode === 'login'
                      ? 'No account? Create one'
                      : 'Already have an account? Sign in'}
                  </Button>
                </Link>
              </div>
            ) : null}
          </>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-xl border border-default bg-background px-3 py-2 text-xs">
              <span className="truncate font-medium text-foreground">{identifier}</span>
              <Button
                variant="ghost"
                size="sm"
                onPress={() => {
                  setStep('identifier');
                  setErrorMessage(null);
                  setStatusMessage(null);
                }}
              >
                Change
              </Button>
            </div>

            {step === 'password' ? (
              <Form className="flex flex-col gap-4" onSubmit={handlePasswordLogin}>
                <TextField isRequired value={password} onChange={setPassword} fullWidth>
                  <Label>Password</Label>
                  <Input type="password" fullWidth />
                </TextField>
                <Button type="submit" variant="primary" fullWidth isDisabled={submitting}>
                  {submitting ? 'Signing In...' : 'Sign In'}
                </Button>
                {policy?.emailOtpEnabled ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    fullWidth
                    isDisabled={submitting}
                    onPress={() => void requestOtp(identifier, 'email')}
                  >
                    Sign in with email OTP instead
                  </Button>
                ) : null}
              </Form>
            ) : step === 'signup' ? (
              <Form className="flex flex-col gap-4" onSubmit={handleSignup}>
                <TextField isRequired value={fullName} onChange={setFullName} fullWidth>
                  <Label>Full Name</Label>
                  <Input type="text" fullWidth />
                </TextField>
                <TextField isRequired value={password} onChange={setPassword} fullWidth>
                  <Label>Password</Label>
                  <Input type="password" fullWidth />
                </TextField>
                <Button type="submit" variant="primary" fullWidth isDisabled={submitting}>
                  {submitting ? 'Creating Account...' : 'Create Account'}
                </Button>
              </Form>
            ) : (
              <Form className="flex flex-col gap-4" onSubmit={handleVerifyOtp}>
                <TextField isRequired value={otpCode} onChange={setOtpCode} fullWidth>
                  <Label>6-Digit Verification Code</Label>
                  <Input type="text" maxLength={6} fullWidth />
                </TextField>
                <Button type="submit" variant="primary" fullWidth isDisabled={submitting}>
                  {submitting ? 'Verifying...' : 'Verify & Continue'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  fullWidth
                  isDisabled={submitting}
                  onPress={() => void requestOtp(identifier, identifierType)}
                >
                  Resend Code
                </Button>
              </Form>
            )}
          </div>
        )}
      </Card.Content>
    </Card>
  );
}
