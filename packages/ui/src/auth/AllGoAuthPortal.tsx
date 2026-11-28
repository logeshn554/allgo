'use client';

import {
  AlertCircleIcon,
  Cancel01Icon,
  Clock01Icon,
  InformationCircleIcon,
  Mail01Icon,
  Reload,
  Shield01Icon,
  SmartPhone01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription } from '../components/alert';
import { Badge } from '../components/badge';
import { Button } from '../components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/card';
import { Field, FieldError, FieldLabel } from '../components/field';
import { Input } from '../components/input';
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from '../components/input-otp';
import { Label } from '../components/label';
import { Separator } from '../components/separator';
import { toast } from '../components/toast';
import { AuthPortalFormSkeleton } from './AuthPortalSkeleton';
import { OAuthProviderIcon } from './OAuthProviderIcon';
import { OnboardingDetailsStep } from './OnboardingDetailsStep';

export interface AuthPortalPolicy {
  appId: string;
  methods: {
    phoneEnabled: boolean;
    emailEnabled: boolean;
    passwordEnabled: boolean;
    otpEnabled: boolean;
    phoneOtp: boolean;
    emailPassword: boolean;
    emailOtp: boolean;
    phonePassword: boolean;
    oauth: boolean;
    allowSelfSignup: boolean;
    twoFactorPolicy: string;
    twoStepMethods: Array<'totp' | 'phone_otp' | 'email_otp'>;
  };
  oauthProviders: Array<{
    slug: string;
    displayName: string;
    providerType: string;
    icon: string | null;
    configured: boolean;
  }>;
}

export interface AuthPortalSuccessPayload {
  authenticated?: boolean;
  accessToken?: string;
  refreshToken?: string;
  deviceId?: string;
  isNewUser?: boolean;
  deviceStatus?: {
    deviceId: string;
    isNewDevice: boolean;
    isTrusted: boolean;
    deviceName: string;
  };
  user?: {
    id: string;
    phone?: string;
    email?: string | null;
    fullName?: string | null;
    roles: string[];
    status: string;
  };
}

export interface AllGoAuthPortalProps {
  appId: 'customer' | 'merchant' | 'partner' | 'hub' | 'admin' | string;
  apiBaseUrl?: string;
  title?: string;
  subtitle?: string;
  brandInitial?: string;
  mode?: 'login' | 'signup';
  switchModeHref?: string;
  enableOnboarding?: boolean;
  collectAddress?: boolean;
  redirectIfAuthenticatedTo?: string;
  initialPolicy?: AuthPortalPolicy | null;
  onSwitchMode?: (href: string) => void;
  onAuthenticated: (result: AuthPortalSuccessPayload) => void;
}

const policyMemoryCache = new Map<string, AuthPortalPolicy>();

type AuthStep =
  | 'identifier'
  | 'password'
  | 'signup'
  | 'otp'
  | 'two_factor'
  | 'forgot_password'
  | 'onboarding';

type TwoFactorMethod = 'totp' | 'phone_otp' | 'email_otp' | 'backup_code';

export function AllGoAuthPortal({
  appId,
  apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000',
  title = 'Sign in to AllGo',
  subtitle,
  brandInitial = 'A',
  mode = 'login',
  switchModeHref,
  enableOnboarding = false,
  collectAddress = false,
  redirectIfAuthenticatedTo,
  initialPolicy = null,
  onSwitchMode,
  onAuthenticated,
}: AllGoAuthPortalProps) {
  const baseUrl = useMemo(() => apiBaseUrl.replace(/\/+$/, ''), [apiBaseUrl]);
  const policyCacheKey = `${baseUrl}:${appId}`;
  const seededPolicy = initialPolicy ?? policyMemoryCache.get(policyCacheKey) ?? null;
  if (initialPolicy) {
    policyMemoryCache.set(policyCacheKey, initialPolicy);
  }
  const [policy, setPolicy] = useState<AuthPortalPolicy | null>(seededPolicy);
  const [loadingPolicy, setLoadingPolicy] = useState(!seededPolicy);

  const [step, setStep] = useState<AuthStep>('identifier');
  const [identifier, setIdentifier] = useState('');
  const [identifierType, setIdentifierType] = useState<'phone' | 'email'>('phone');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpChannel, setOtpChannel] = useState<'phone' | 'email'>('phone');
  const [otpResendCooldown, setOtpResendCooldown] = useState(0);

  useEffect(() => {
    if (otpResendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpResendCooldown]);

  // 2FA / Two-step OTP state
  const [twoFactorToken, setTwoFactorToken] = useState('');
  const [twoFactorMethods, setTwoFactorMethods] = useState<TwoFactorMethod[]>(['totp']);
  const [selectedTwoFactorMethod, setSelectedTwoFactorMethod] = useState<TwoFactorMethod>('totp');
  const [twoFactorOtpSentTo, setTwoFactorOtpSentTo] = useState<string | null>(null);
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');

  // Reset password state
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Post-OTP / OAuth Onboarding state (Name, Email, Phone, Delivery Location)
  const [pendingAuthResult, setPendingAuthResult] = useState<AuthPortalSuccessPayload | null>(null);
  const [hasExistingAddress, setHasExistingAddress] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [providerLoadError, setProviderLoadError] = useState<string | null>(null);
  const [trustThisDevice] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<
      Record<
        | 'identifier'
        | 'password'
        | 'fullName'
        | 'otpCode'
        | 'twoFactorCode'
        | 'resetCode'
        | 'newPassword',
        string
      >
    >
  >({});

  const clearFieldError = useCallback(
    (
      field:
        | 'identifier'
        | 'password'
        | 'fullName'
        | 'otpCode'
        | 'twoFactorCode'
        | 'resetCode'
        | 'newPassword',
    ) => {
      setFieldErrors((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
    },
    [],
  );

  const onAuthenticatedRef = useRef(onAuthenticated);
  useEffect(() => {
    onAuthenticatedRef.current = onAuthenticated;
  }, [onAuthenticated]);

  const exchangedOauthCodeRef = useRef<string | null>(null);

  const getDeviceId = useCallback(() => {
    if (typeof window === 'undefined') return 'web_ssr';
    try {
      const existing = window.localStorage.getItem('allgo_device_id');
      if (existing?.trim()) return existing.trim();
      const generated =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `web_${crypto.randomUUID()}`
          : `web_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
      window.localStorage.setItem('allgo_device_id', generated);
      return generated;
    } catch {
      return 'web_browser';
    }
  }, []);

  const getCsrfToken = useCallback(() => {
    if (typeof document === 'undefined') return null;
    const normalized = (appId || 'default').trim().toLowerCase();
    const safe = normalized.replace(/[^a-z0-9_-]/g, '');
    const appCsrfName =
      !normalized || normalized === 'default' || normalized === 'admin'
        ? 'allgo_csrf_token'
        : `allgo_csrf_${safe}`;
    for (const name of [appCsrfName, 'allgo_csrf_token']) {
      const match = document.cookie.match(new RegExp(`(^|;\\s*)(${name})=([^;]*)`));
      if (match && typeof match[3] === 'string') {
        return decodeURIComponent(match[3]);
      }
    }
    return null;
  }, [appId]);

  const apiCall = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const csrfToken = getCsrfToken();
      const res = await fetch(`${baseUrl}${path}`, {
        ...init,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-AllGo-Client': 'web',
          'X-AllGo-App': appId,
          'X-AllGo-Device-Id': getDeviceId(),
          ...(csrfToken ? { 'X-AllGo-CSRF': csrfToken } : {}),
          ...(init?.headers || {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = Array.isArray(data?.message)
          ? data.message.join('. ')
          : data?.message || 'Authentication request failed.';
        throw new Error(msg);
      }
      return data as T;
    },
    [baseUrl, appId, getDeviceId, getCsrfToken],
  );

  const handleAuthResponse = useCallback(
    async (res: any) => {
      if (res?.requiresTwoFactor && res?.twoFactorToken) {
        setTwoFactorToken(res.twoFactorToken);
        const methods: TwoFactorMethod[] = res.methods?.length ? res.methods : ['totp'];
        setTwoFactorMethods(methods);
        setSelectedTwoFactorMethod(res.preferredMethod || methods[0]!);
        setMaskedPhone(res.maskedPhone || null);
        setMaskedEmail(res.maskedEmail || null);
        setTwoFactorOtpSentTo(null);
        setTwoFactorCode('');
        setStep('two_factor');
        return;
      }

      if (enableOnboarding && res?.user) {
        const u = res.user;
        const missingProfile = !u.fullName || !u.email || !u.phone;
        let hasAddress = !collectAddress;
        if (collectAddress) {
          try {
            const addrs = await apiCall<any[]>('/v1/addresses');
            hasAddress = Array.isArray(addrs) && addrs.length > 0;
          } catch {
            hasAddress = false;
          }
        }
        if (missingProfile || !hasAddress) {
          setPendingAuthResult(res);
          setHasExistingAddress(hasAddress);
          setError(null);
          setInfo(null);
          toast.add({
            title: 'Almost there!',
            description: 'Complete your profile & delivery details to get started.',
            type: 'info',
            timeout: 5000,
          });
          setStep('onboarding');
          return;
        }
      }

      onAuthenticatedRef.current({
        ...res,
        isNewUser: res?.isNew ?? res?.isNewUser ?? res?.created ?? false,
      });
    },
    [apiCall, collectAddress, enableOnboarding],
  );

  const loadProviders = useCallback(async () => {
    const cached = initialPolicy ?? policyMemoryCache.get(policyCacheKey) ?? null;
    if (!cached) {
      setLoadingPolicy(true);
    }
    setProviderLoadError(null);
    setError(null);
    try {
      const data = await apiCall<AuthPortalPolicy>(
        `/v1/auth/providers/public?app=${encodeURIComponent(appId)}`,
      );
      policyMemoryCache.set(policyCacheKey, data);
      setPolicy(data);
      if (data.methods.phoneEnabled && !data.methods.emailEnabled) {
        setIdentifierType('phone');
      } else if (data.methods.emailEnabled && !data.methods.phoneEnabled) {
        setIdentifierType('email');
      }
    } catch (err: any) {
      if (!cached) {
        setProviderLoadError(
          err?.message || 'Unable to reach the authentication service. Please try again.',
        );
      }
    } finally {
      setLoadingPolicy(false);
    }
  }, [apiCall, appId, initialPolicy, policyCacheKey]);

  useEffect(() => {
    void loadProviders();

    // Handle OAuth callback code or session_expired notice in URL
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const sessionExpiredParam = params.get('session_expired') === '1';
      const addAccountParam = params.get('add_account') === '1';
      if (sessionExpiredParam) {
        setSessionExpired(true);
      }
      const oauthCode = params.get('oauth_code');
      const oauthError = params.get('oauth_error');
      if (oauthError) {
        setError(oauthError);
      } else if (oauthCode && exchangedOauthCodeRef.current !== oauthCode) {
        exchangedOauthCodeRef.current = oauthCode;
        apiCall('/v1/auth/oauth/exchange', {
          method: 'POST',
          body: JSON.stringify({ code: oauthCode }),
        })
          .then(handleAuthResponse)
          .catch((err) => setError(err?.message || 'Social sign-in failed.'));
      } else if (
        redirectIfAuthenticatedTo &&
        !sessionExpiredParam &&
        !addAccountParam &&
        !oauthCode
      ) {
        apiCall<{ id?: string }>('/v1/auth/me')
          .then((me) => {
            if (me?.id) {
              window.location.replace(redirectIfAuthenticatedTo);
            }
          })
          .catch(() => {});
      }
    }
  }, [apiCall, handleAuthResponse, loadProviders, redirectIfAuthenticatedTo]);

  const dynamicSubtitle = useMemo(() => {
    if (subtitle) return subtitle;
    if (step === 'onboarding') return 'Complete your profile & delivery details to get started.';
    if (step === 'otp') {
      return otpChannel === 'phone'
        ? `Enter the 6-digit verification code sent via SMS to ${identifier}.`
        : `Enter the 6-digit verification code sent to ${identifier}.`;
    }
    if (step === 'two_factor') return 'Verify your identity with your second authentication step.';
    if (step === 'password') return 'Enter your password to sign in to your account.';
    if (step === 'signup') return 'Create a password to finish setting up your account.';
    if (step === 'forgot_password')
      return 'Enter the reset code we sent and choose a new password.';
    if (!policy) {
      return mode === 'signup'
        ? 'Create your account to get started.'
        : 'Sign in to your account to continue.';
    }
    const { phoneEnabled, emailEnabled, passwordEnabled, otpEnabled } = policy.methods;
    if (phoneEnabled && !emailEnabled && otpEnabled && !passwordEnabled) {
      return mode === 'signup'
        ? 'Verify your mobile number with a one-time SMS code to get started.'
        : 'Sign in quickly using your mobile number and a 6-digit OTP.';
    }
    if (emailEnabled && !phoneEnabled && passwordEnabled && !otpEnabled) {
      return mode === 'signup'
        ? 'Create your account with your email address and password.'
        : 'Sign in with your email address and password.';
    }
    if (phoneEnabled && emailEnabled) {
      return mode === 'signup'
        ? 'Enter your mobile number or email address to create an account.'
        : 'Enter your mobile number or email address to sign in.';
    }
    return mode === 'signup'
      ? 'Create your account to get started.'
      : 'Sign in to your account to continue.';
  }, [policy, subtitle, mode, step, otpChannel, identifier]);

  const handleIdentifierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy) return;
    setError(null);
    setInfo(null);
    const trimmed = identifier.trim();
    if (!trimmed) {
      const msg =
        policy.methods.phoneEnabled && !policy.methods.emailEnabled
          ? 'Please enter your 10-digit mobile number.'
          : policy.methods.emailEnabled && !policy.methods.phoneEnabled
            ? 'Please enter your email address.'
            : 'Please enter your mobile number or email address.';
      setFieldErrors({ identifier: msg });
      return;
    }

    // ── Client-side format validation (no server round-trip for bad input) ──
    const phoneOnly = policy.methods.phoneEnabled && !policy.methods.emailEnabled;
    const emailOnly = policy.methods.emailEnabled && !policy.methods.phoneEnabled;
    const looksLikePhone = /^[+\d]/.test(trimmed) || /^\d/.test(trimmed);
    const PHONE_RE = /^(\+91)?[6-9]\d{9}$/; // Indian mobile: 10 digits, starts 6-9
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/; // basic email shape

    if (phoneOnly) {
      // Strip optional +91 / 0 prefix for digit count check
      const digits = trimmed.replace(/^\+?91/, '').replace(/^0/, '');
      if (!PHONE_RE.test(trimmed.replace(/\s/g, '')) && !/^[6-9]\d{9}$/.test(digits)) {
        setFieldErrors({ identifier: 'Please enter a valid 10-digit mobile number.' });
        return;
      }
    } else if (emailOnly) {
      if (!EMAIL_RE.test(trimmed)) {
        setFieldErrors({ identifier: 'Please enter a valid email address.' });
        return;
      }
    } else {
      // Mixed mode — detect intent and validate accordingly
      if (looksLikePhone) {
        const digits = trimmed.replace(/^\+?91/, '').replace(/^0/, '');
        if (!/^[6-9]\d{9}$/.test(digits) && !PHONE_RE.test(trimmed.replace(/\s/g, ''))) {
          setFieldErrors({ identifier: 'Please enter a valid 10-digit mobile number.' });
          return;
        }
      } else {
        if (!EMAIL_RE.test(trimmed)) {
          setFieldErrors({ identifier: 'Please enter a valid mobile number or email address.' });
          return;
        }
      }
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const lookup = await apiCall<{
        exists: boolean;
        identifierType: 'email' | 'phone';
        normalizedIdentifier: string;
        allowSelfSignup: boolean;
        hasPassword: boolean;
        availableMethods: { password: boolean; emailOtp: boolean; phoneOtp: boolean };
      }>('/v1/auth/lookup', {
        method: 'POST',
        body: JSON.stringify({ identifier: trimmed, appId }),
      });

      setIdentifier(lookup.normalizedIdentifier);
      setIdentifierType(lookup.identifierType);

      if (lookup.identifierType === 'phone') {
        if (lookup.availableMethods.phoneOtp && !lookup.availableMethods.password) {
          const otpRes = await apiCall<{ cooldownSeconds?: number }>('/v1/auth/otp/send', {
            method: 'POST',
            body: JSON.stringify({ phone: lookup.normalizedIdentifier, appId }),
          });
          setOtpChannel('phone');
          setOtpCode('');
          setOtpResendCooldown(otpRes?.cooldownSeconds ?? 60);
          toast.add({
            title: 'OTP Sent',
            description: `Verification code sent to ${lookup.normalizedIdentifier}`,
            type: 'success',
            timeout: 4000,
          });
          setStep('otp');
        } else if (lookup.availableMethods.password) {
          setStep('password');
        } else {
          throw new Error('Phone sign-in is not available for this app.');
        }
      } else {
        if (
          lookup.availableMethods.password &&
          (lookup.exists || !lookup.availableMethods.emailOtp)
        ) {
          if (!lookup.exists && lookup.allowSelfSignup && policy.methods.emailPassword) {
            setStep('signup');
          } else {
            setStep('password');
          }
        } else if (lookup.availableMethods.emailOtp) {
          const otpRes = await apiCall<{ cooldownSeconds?: number }>('/v1/auth/email/otp/send', {
            method: 'POST',
            body: JSON.stringify({ email: lookup.normalizedIdentifier, appId }),
          });
          setOtpChannel('email');
          setOtpCode('');
          setOtpResendCooldown(otpRes?.cooldownSeconds ?? 60);
          toast.add({
            title: 'Code Sent',
            description: `Verification code sent to ${lookup.normalizedIdentifier}`,
            type: 'success',
            timeout: 4000,
          });
          setStep('otp');
        } else {
          throw new Error('Email sign-in is not available for this app.');
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to continue.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setFieldErrors({ password: 'Please enter your password.' });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await apiCall('/v1/auth/password/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          password,
          appId,
          platform: 'WEB',
          deviceId: getDeviceId(),
          trustDevice: trustThisDevice,
        }),
      });
      await handleAuthResponse(res);
    } catch (err: any) {
      setError(err?.message || 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const nextErrors: { fullName?: string; password?: string } = {};
    if (!fullName.trim()) {
      nextErrors.fullName = 'Please enter your full name.';
    }
    if (!password || password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters long.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await apiCall('/v1/auth/email/register', {
        method: 'POST',
        body: JSON.stringify({
          email: identifier,
          password,
          fullName: fullName.trim(),
          appId,
          platform: 'WEB',
          deviceId: getDeviceId(),
        }),
      });
      await handleAuthResponse(res);
    } catch (err: any) {
      setError(err?.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (otpCode.trim().length < 6) {
      setFieldErrors({ otpCode: 'Please enter the 6-digit verification code.' });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      const deviceId = getDeviceId();
      const res =
        otpChannel === 'phone'
          ? await apiCall('/v1/auth/otp/verify', {
              method: 'POST',
              body: JSON.stringify({
                phone: identifier,
                code: otpCode.trim(),
                appId,
                platform: 'WEB',
                deviceId,
                trustDevice: trustThisDevice,
              }),
            })
          : await apiCall('/v1/auth/email/otp/verify', {
              method: 'POST',
              body: JSON.stringify({
                email: identifier,
                code: otpCode.trim(),
                appId,
                platform: 'WEB',
                deviceId,
                trustDevice: trustThisDevice,
              }),
            });
      await handleAuthResponse(res);
    } catch (err: any) {
      setError(err?.message || 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendTwoStepOtp = async (channel: 'phone' | 'email') => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await apiCall<{ sent: boolean; destination: string | null }>(
        '/v1/auth/2fa/send-otp',
        {
          method: 'POST',
          body: JSON.stringify({ twoFactorToken, channel }),
        },
      );
      setTwoFactorOtpSentTo(res.destination || channel);
      toast.add({
        title: 'Code Sent',
        description: `Two-step code sent to ${res.destination || channel}`,
        type: 'success',
        timeout: 4000,
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to send two-step code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!twoFactorCode.trim()) {
      setFieldErrors({
        twoFactorCode:
          selectedTwoFactorMethod === 'backup_code'
            ? 'Please enter your backup code.'
            : 'Please enter the 6-digit verification code.',
      });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await apiCall('/v1/auth/2fa/verify-login', {
        method: 'POST',
        body: JSON.stringify({
          twoFactorToken,
          code: twoFactorCode.trim(),
          method: selectedTwoFactorMethod,
          isBackupCode: selectedTwoFactorMethod === 'backup_code',
          platform: 'WEB',
          appId,
          deviceId: getDeviceId(),
          trustDevice: trustThisDevice,
        }),
      });
      await handleAuthResponse(res);
    } catch (err: any) {
      setError(err?.message || 'Invalid two-factor code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestPasswordReset = async () => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      await apiCall('/v1/auth/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ identifier, appId }),
      });
      toast.add({
        title: 'Reset Code Sent',
        description: `Password reset code sent to ${identifier}`,
        type: 'success',
        timeout: 5000,
      });
      setStep('forgot_password');
    } catch (err: any) {
      setError(err?.message || 'Unable to send reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const nextErrors: { resetCode?: string; newPassword?: string } = {};
    if (!resetCode.trim()) {
      nextErrors.resetCode = 'Please enter the 6-digit reset code.';
    }
    if (!newPassword || newPassword.length < 8) {
      nextErrors.newPassword = 'New password must be at least 8 characters long.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await apiCall('/v1/auth/password/reset', {
        method: 'POST',
        body: JSON.stringify({ identifier, code: resetCode.trim(), newPassword, appId }),
      });
      toast.add({
        title: 'Password Updated',
        description: 'Your password has been reset. You can now sign in.',
        type: 'success',
        timeout: 5000,
      });
      setPassword('');
      setStep('password');
    } catch (err: any) {
      setError(err?.message || 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      className={`mx-auto w-full overflow-hidden rounded-2xl border-border/80 bg-card ${step === 'onboarding' ? 'max-w-lg' : 'max-w-md'}`}
    >
      <CardHeader className="text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary text-xl font-bold text-primary-foreground shadow-sm">
          {brandInitial}
        </div>
        {step !== 'identifier' && (
          <div className="flex justify-center pt-0.5">
            <Badge variant="secondary" className="text-[10px] font-medium">
              {step === 'otp'
                ? 'Verification Code'
                : step === 'two_factor'
                  ? 'Two-Step Security'
                  : step === 'forgot_password'
                    ? 'Reset Password'
                    : step === 'onboarding'
                      ? 'Complete Profile'
                      : step === 'signup'
                        ? 'Create Account'
                        : 'Password Sign In'}
            </Badge>
          </div>
        )}
        <CardTitle className="text-xl font-bold tracking-tight">{title}</CardTitle>
        <CardDescription className="text-xs sm:text-sm">{dynamicSubtitle}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 px-5  sm:px-6">
        {sessionExpired && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-950 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-100"
          >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <HugeiconsIcon icon={Clock01Icon} className="size-4" strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
              <p className="text-sm font-medium leading-tight">Session expired</p>
              <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
                Your session has timed out. Please sign in again to continue.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSessionExpired(false)}
              aria-label="Dismiss session expired notice"
              className="rounded-md p-1 text-amber-700/70 transition-colors hover:bg-amber-500/15 hover:text-amber-900 dark:text-amber-300/70 dark:hover:text-amber-100"
            >
              <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" strokeWidth={2} />
            </button>
          </div>
        )}
        {error && (
          <Alert variant="destructive">
            <HugeiconsIcon icon={AlertCircleIcon} className="size-4" strokeWidth={2} />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {info && (
          <Alert>
            <HugeiconsIcon icon={InformationCircleIcon} className="size-4" strokeWidth={2} />
            <AlertDescription>{info}</AlertDescription>
          </Alert>
        )}

        {loadingPolicy ? (
          <AuthPortalFormSkeleton showSwitchMode={Boolean(switchModeHref)} />
        ) : providerLoadError ? (
          <div className="space-y-4 rounded-xl border border-destructive/20 bg-destructive/5 p-5 text-center">
            <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive font-semibold text-base">
              !
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Authentication Service Unavailable
              </p>
              <p className="text-xs text-muted-foreground">{providerLoadError}</p>
              <p className="text-[11px] text-muted-foreground pt-1">
                We&apos;re having trouble connecting right now. Please check your internet
                connection and try again in a moment.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => void loadProviders()}
            >
              <HugeiconsIcon icon={Reload} strokeWidth={2} /> Retry Connection
            </Button>
          </div>
        ) : step === 'identifier' ? (
          <>
            {(policy?.methods.phoneEnabled || policy?.methods.emailEnabled) && (
              <form onSubmit={handleIdentifierSubmit} noValidate className="space-y-4">
                <Field data-invalid={Boolean(fieldErrors.identifier)}>
                  <FieldLabel htmlFor="allgo-identifier">
                    {policy.methods.phoneEnabled && !policy.methods.emailEnabled
                      ? 'Mobile Number'
                      : policy.methods.emailEnabled && !policy.methods.phoneEnabled
                        ? 'Email Address'
                        : 'Mobile Number or Email'}
                  </FieldLabel>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
                      <HugeiconsIcon
                        icon={
                          policy.methods.phoneEnabled && !policy.methods.emailEnabled
                            ? SmartPhone01Icon
                            : policy.methods.emailEnabled && !policy.methods.phoneEnabled
                              ? Mail01Icon
                              : Shield01Icon
                        }
                        className="size-4"
                        strokeWidth={2}
                      />
                    </span>
                    <Input
                      id="allgo-identifier"
                      type={
                        policy.methods.phoneEnabled && !policy.methods.emailEnabled ? 'tel' : 'text'
                      }
                      value={identifier}
                      aria-invalid={Boolean(fieldErrors.identifier)}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        clearFieldError('identifier');
                      }}
                      autoComplete={
                        policy.methods.phoneEnabled && !policy.methods.emailEnabled
                          ? 'tel'
                          : 'username'
                      }
                      className="h-10 pl-9"
                    />
                  </div>
                  {fieldErrors.identifier && (
                    <FieldError className="text-xs">{fieldErrors.identifier}</FieldError>
                  )}
                  {!fieldErrors.identifier &&
                    policy.methods.phoneEnabled &&
                    !policy.methods.emailEnabled &&
                    policy.methods.otpEnabled &&
                    !policy.methods.passwordEnabled && (
                      <p className="text-[11px] text-muted-foreground">
                        We&apos;ll send a 6-digit verification code via SMS.
                      </p>
                    )}
                </Field>
                <Button type="submit" className="h-10 w-full font-semibold" disabled={submitting}>
                  {submitting
                    ? 'Sending code...'
                    : policy.methods.otpEnabled && !policy.methods.passwordEnabled
                      ? 'Send OTP'
                      : 'Continue'}
                </Button>
              </form>
            )}

            {policy?.methods.oauth && policy.oauthProviders.length > 0 && (
              <>
                {(policy.methods.phoneEnabled || policy.methods.emailEnabled) && (
                  <div className="relative my-2 flex items-center">
                    <Separator className="flex-1" />
                    <span className="px-3 text-xs uppercase text-muted-foreground">or</span>
                    <Separator className="flex-1" />
                  </div>
                )}
                <div className="grid gap-2">
                  {policy.oauthProviders.map((p) => (
                    <Button
                      key={p.slug}
                      type="button"
                      variant="outline"
                      className="w-full gap-2"
                      onClick={() => {
                        const redirect =
                          typeof window !== 'undefined' ? window.location.href.split('?')[0] : '';
                        window.location.href = `${baseUrl}/v1/auth/oauth/${encodeURIComponent(p.slug)}/authorize?app=${encodeURIComponent(appId)}&redirect=${encodeURIComponent(redirect || '')}`;
                      }}
                    >
                      <OAuthProviderIcon slug={p.slug} />
                      <span>Continue with {p.displayName}</span>
                    </Button>
                  ))}
                </div>
              </>
            )}

            {switchModeHref && (
              <div className="pt-2 text-center text-xs text-muted-foreground">
                {mode === 'signup' ? (
                  <>
                    Already have an account?{' '}
                    <a
                      href={switchModeHref}
                      onClick={(e) => {
                        if (onSwitchMode) {
                          e.preventDefault();
                          onSwitchMode(switchModeHref);
                        }
                      }}
                      className="font-medium text-primary hover:underline"
                    >
                      Sign in
                    </a>
                  </>
                ) : (
                  <>
                    No account?{' '}
                    <a
                      href={switchModeHref}
                      onClick={(e) => {
                        if (onSwitchMode) {
                          e.preventDefault();
                          onSwitchMode(switchModeHref);
                        }
                      }}
                      className="font-medium text-primary hover:underline"
                    >
                      Create an account
                    </a>
                  </>
                )}
              </div>
            )}
          </>
        ) : step === 'password' ? (
          <form onSubmit={handlePasswordLogin} noValidate className="space-y-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{identifier}</span>
              <button
                type="button"
                className="underline hover:text-foreground"
                onClick={() => {
                  setStep('identifier');
                  setPassword('');
                  setFieldErrors({});
                  setError(null);
                }}
              >
                Change
              </button>
            </div>
            <Field data-invalid={Boolean(fieldErrors.password)}>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="allgo-password">Password</FieldLabel>
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline hover:text-foreground"
                  onClick={handleRequestPasswordReset}
                >
                  Forgot password?
                </button>
              </div>
              <Input
                id="allgo-password"
                type="password"
                value={password}
                aria-invalid={Boolean(fieldErrors.password)}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                placeholder="Enter your password"
                autoComplete="current-password"
              />
              {fieldErrors.password && <FieldError>{fieldErrors.password}</FieldError>}
            </Field>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign In'}
            </Button>
            {((identifierType === 'phone' && policy?.methods.phoneOtp) ||
              (identifierType === 'email' && policy?.methods.emailOtp)) && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  setError(null);
                  try {
                    if (identifierType === 'phone') {
                      const otpRes = await apiCall<{ cooldownSeconds?: number }>(
                        '/v1/auth/otp/send',
                        {
                          method: 'POST',
                          body: JSON.stringify({ phone: identifier, appId }),
                        },
                      );
                      setOtpChannel('phone');
                      setOtpResendCooldown(otpRes?.cooldownSeconds ?? 60);
                    } else {
                      const otpRes = await apiCall<{ cooldownSeconds?: number }>(
                        '/v1/auth/email/otp/send',
                        {
                          method: 'POST',
                          body: JSON.stringify({ email: identifier, appId }),
                        },
                      );
                      setOtpChannel('email');
                      setOtpResendCooldown(otpRes?.cooldownSeconds ?? 60);
                    }
                    setOtpCode('');
                    toast.add({
                      title: 'Code Sent',
                      description: `Verification code sent to ${identifier}`,
                      type: 'success',
                      timeout: 4000,
                    });
                    setStep('otp');
                  } catch (err: any) {
                    setError(err?.message || 'Failed to send OTP.');
                  } finally {
                    setSubmitting(false);
                  }
                }}
              >
                Sign in with OTP instead
              </Button>
            )}
          </form>
        ) : step === 'signup' ? (
          <form onSubmit={handleSignup} noValidate className="space-y-4">
            <Field data-invalid={Boolean(fieldErrors.fullName)}>
              <FieldLabel htmlFor="allgo-fullname">Full Name</FieldLabel>
              <Input
                id="allgo-fullname"
                value={fullName}
                aria-invalid={Boolean(fieldErrors.fullName)}
                onChange={(e) => {
                  setFullName(e.target.value);
                  clearFieldError('fullName');
                }}
                placeholder="Your full name"
              />
              {fieldErrors.fullName && <FieldError>{fieldErrors.fullName}</FieldError>}
            </Field>
            <Field data-invalid={Boolean(fieldErrors.password)}>
              <FieldLabel htmlFor="allgo-signup-password">Create Password (for {appId})</FieldLabel>
              <Input
                id="allgo-signup-password"
                type="password"
                value={password}
                aria-invalid={Boolean(fieldErrors.password)}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                placeholder="Minimum 8 characters"
              />
              {fieldErrors.password && <FieldError>{fieldErrors.password}</FieldError>}
            </Field>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Creating account...' : 'Create Account'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setFieldErrors({});
                setStep('identifier');
              }}
            >
              Back
            </Button>
          </form>
        ) : step === 'otp' ? (
          <form
            onSubmit={handleVerifyOtp}
            noValidate
            className="animate-in fade-in-0 slide-in-from-bottom-1 duration-200 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/35 px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <HugeiconsIcon
                  icon={otpChannel === 'phone' ? SmartPhone01Icon : Mail01Icon}
                  className="size-3.5 shrink-0 text-muted-foreground"
                  strokeWidth={2}
                />
                <span className="truncate font-medium text-foreground">{identifier}</span>
              </div>
              <button
                type="button"
                className="shrink-0 font-semibold text-primary hover:underline"
                onClick={() => {
                  setFieldErrors({});
                  setStep('identifier');
                  setOtpCode('');
                  setOtpResendCooldown(0);
                }}
              >
                Edit
              </button>
            </div>
            <Field data-invalid={Boolean(fieldErrors.otpCode)}>
              <FieldLabel className="justify-center text-center text-xs font-medium text-muted-foreground">
                Enter 6-digit verification code
              </FieldLabel>
              <div className="flex justify-center py-1.5">
                <InputOTP
                  maxLength={6}
                  value={otpCode}
                  onChange={(val) => {
                    setOtpCode(val);
                    clearFieldError('otpCode');
                  }}
                >
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                  </InputOTPGroup>
                  <InputOTPSeparator />
                  <InputOTPGroup>
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </div>
              {fieldErrors.otpCode && (
                <FieldError className="text-center text-xs">{fieldErrors.otpCode}</FieldError>
              )}
            </Field>
            <Button
              type="submit"
              className="h-10 w-full font-semibold"
              disabled={submitting || otpCode.trim().length < 6}
            >
              {submitting ? 'Verifying...' : 'Verify & Continue'}
            </Button>
            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <button
                type="button"
                disabled={submitting || otpResendCooldown > 0}
                className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
                onClick={async () => {
                  if (otpResendCooldown > 0) return;
                  setSubmitting(true);
                  setError(null);
                  try {
                    const otpRes =
                      otpChannel === 'phone'
                        ? await apiCall<{ cooldownSeconds?: number }>('/v1/auth/otp/send', {
                            method: 'POST',
                            body: JSON.stringify({ phone: identifier, appId }),
                          })
                        : await apiCall<{ cooldownSeconds?: number }>('/v1/auth/email/otp/send', {
                            method: 'POST',
                            body: JSON.stringify({ email: identifier, appId }),
                          });
                    setOtpResendCooldown(otpRes?.cooldownSeconds ?? 60);
                    toast.add({
                      title: 'Code Resent',
                      description: `A new 6-digit code was sent to ${identifier}`,
                      type: 'success',
                      timeout: 4000,
                    });
                  } catch (err: any) {
                    const msg = err?.message || 'Unable to resend verification code.';
                    const match = typeof msg === 'string' ? msg.match(/(\d+)\s*s/i) : null;
                    if (match) {
                      setOtpResendCooldown(Number(match[1]));
                    }
                    setError(msg);
                  } finally {
                    setSubmitting(false);
                  }
                }}
              >
                {otpResendCooldown > 0 ? (
                  <>
                    <HugeiconsIcon icon={Clock01Icon} className="size-3.5" strokeWidth={2} />
                    <span>Resend in 0:{String(otpResendCooldown).padStart(2, '0')}</span>
                  </>
                ) : (
                  <span>Resend OTP</span>
                )}
              </button>
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground hover:underline"
                onClick={() => {
                  setFieldErrors({});
                  setStep('identifier');
                  setOtpCode('');
                  setOtpResendCooldown(0);
                }}
              >
                Use another {otpChannel === 'phone' ? 'phone number' : 'email'}
              </button>
            </div>
          </form>
        ) : step === 'two_factor' ? (
          <form onSubmit={handleVerifyTwoFactor} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label>Two-Step Verification Method</Label>
              <div className="flex flex-wrap gap-1.5">
                {twoFactorMethods.map((m) => (
                  <Button
                    key={m}
                    type="button"
                    size="sm"
                    variant={selectedTwoFactorMethod === m ? 'default' : 'outline'}
                    onClick={() => {
                      setSelectedTwoFactorMethod(m);
                      setTwoFactorCode('');
                    }}
                  >
                    {m === 'totp'
                      ? 'Authenticator App'
                      : m === 'phone_otp'
                        ? `Phone OTP${maskedPhone ? ` (${maskedPhone})` : ''}`
                        : m === 'email_otp'
                          ? `Email OTP${maskedEmail ? ` (${maskedEmail})` : ''}`
                          : 'Backup Code'}
                  </Button>
                ))}
              </div>
            </div>

            {(selectedTwoFactorMethod === 'phone_otp' ||
              selectedTwoFactorMethod === 'email_otp') && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={submitting}
                onClick={() =>
                  handleSendTwoStepOtp(selectedTwoFactorMethod === 'phone_otp' ? 'phone' : 'email')
                }
              >
                {twoFactorOtpSentTo
                  ? `Resend Code to ${twoFactorOtpSentTo}`
                  : `Send Code to ${selectedTwoFactorMethod === 'phone_otp' ? maskedPhone || 'Phone' : maskedEmail || 'Email'}`}
              </Button>
            )}

            <Field data-invalid={Boolean(fieldErrors.twoFactorCode)}>
              <FieldLabel htmlFor="allgo-2fa-code">
                {selectedTwoFactorMethod === 'backup_code' ? 'Backup Code' : '6-Digit Code'}
              </FieldLabel>
              <Input
                id="allgo-2fa-code"
                value={twoFactorCode}
                aria-invalid={Boolean(fieldErrors.twoFactorCode)}
                onChange={(e) => {
                  setTwoFactorCode(e.target.value);
                  clearFieldError('twoFactorCode');
                }}
                placeholder={selectedTwoFactorMethod === 'backup_code' ? 'XXXX-XXXX' : '123456'}
              />
              {fieldErrors.twoFactorCode && <FieldError>{fieldErrors.twoFactorCode}</FieldError>}
            </Field>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Verifying...' : 'Verify & Complete Sign In'}
            </Button>
          </form>
        ) : step === 'onboarding' && pendingAuthResult?.user ? (
          <OnboardingDetailsStep
            user={pendingAuthResult.user}
            hasExistingAddress={hasExistingAddress}
            collectDeliveryAddress={collectAddress}
            apiCall={apiCall}
            onError={setError}
            onInfo={setInfo}
            onComplete={(updatedUser) => {
              onAuthenticated({
                ...pendingAuthResult,
                isNewUser:
                  (pendingAuthResult as any)?.isNew ?? pendingAuthResult?.isNewUser ?? true,
                user: {
                  ...pendingAuthResult.user!,
                  ...updatedUser,
                },
              });
            }}
          />
        ) : (
          <form onSubmit={handleResetPassword} noValidate className="space-y-4">
            <Field data-invalid={Boolean(fieldErrors.resetCode)}>
              <FieldLabel htmlFor="allgo-reset-code">6-Digit Reset Code</FieldLabel>
              <Input
                id="allgo-reset-code"
                value={resetCode}
                aria-invalid={Boolean(fieldErrors.resetCode)}
                onChange={(e) => {
                  setResetCode(e.target.value);
                  clearFieldError('resetCode');
                }}
                placeholder="123456"
              />
              {fieldErrors.resetCode && <FieldError>{fieldErrors.resetCode}</FieldError>}
            </Field>
            <Field data-invalid={Boolean(fieldErrors.newPassword)}>
              <FieldLabel htmlFor="allgo-new-password">New Password (for {appId})</FieldLabel>
              <Input
                id="allgo-new-password"
                type="password"
                value={newPassword}
                aria-invalid={Boolean(fieldErrors.newPassword)}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  clearFieldError('newPassword');
                }}
                placeholder="Minimum 8 characters"
              />
              {fieldErrors.newPassword && <FieldError>{fieldErrors.newPassword}</FieldError>}
            </Field>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Updating...' : 'Reset Password'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setFieldErrors({});
                setStep('password');
              }}
            >
              Back to Sign In
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
