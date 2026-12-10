'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button, Checkbox, Form, Link, Tabs } from '@heroui/react';
import {
  detectCurrentLocation,
  resolveCoordinatesFromAddress,
} from '@org/app-core';
import { MapPreview } from '../mobility/map-preview';
import { AppButton } from '../buttons/app-button';
import { appToast } from '../feedback/app-feedback';
import { AppInput, OtpInput, PasswordInput } from '../inputs/app-inputs';
import { AuthErrorMessage, AuthInfoAlert, AuthSuccessMessage } from './auth-layout';
import {
  AuthPhoneField,
  combinePhoneNumber,
  isValidE164Phone,
  renderNextLink,
  splitInitialPhone,
} from './auth-phone-input';

export type IdentifierMode = 'email' | 'phone' | 'unknown';

export function detectIdentifierMode(raw: string): IdentifierMode {
  const trimmed = raw.trim();
  if (!trimmed) return 'unknown';
  if (trimmed.includes('@') || /[a-zA-Z]/.test(trimmed)) {
    return 'email';
  }
  return 'phone';
}

export interface UnifiedIdentifierLoginFormProps {
  forgotPasswordHref?: string;
  onEmailSubmit: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  onPhonePasswordSubmit?: (
    phoneNumber: string,
    password: string,
    rememberMe?: boolean,
  ) => Promise<void>;
  onPhoneSubmit: (phoneNumber: string) => Promise<void>;
  onPhoneVerify?: (phoneNumber: string, code: string) => Promise<void>;
}

export function UnifiedIdentifierLoginForm({
  forgotPasswordHref,
  onEmailSubmit,
  onPhonePasswordSubmit,
  onPhoneSubmit,
  onPhoneVerify,
}: UnifiedIdentifierLoginFormProps) {
  const [tab, setTab] = useState<'email-password' | 'phone-password' | 'phone-otp'>(
    'email-password',
  );
  const [email, setEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [rememberEmail, setRememberEmail] = useState(true);

  const [phonePwdCountry, setPhonePwdCountry] = useState('IN');
  const [phonePwdLocal, setPhonePwdLocal] = useState('');
  const [phonePassword, setPhonePassword] = useState('');
  const [rememberPhone, setRememberPhone] = useState(true);

  const [otpCountry, setOtpCountry] = useState('IN');
  const [otpLocal, setOtpLocal] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailPasswordError, setEmailPasswordError] = useState<string | null>(null);
  const [phonePwdError, setPhonePwdError] = useState<string | null>(null);
  const [phonePasswordError, setPhonePasswordError] = useState<string | null>(null);
  const [otpPhoneError, setOtpPhoneError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function clearErrors() {
    setEmailError(null);
    setEmailPasswordError(null);
    setPhonePwdError(null);
    setPhonePasswordError(null);
    setOtpPhoneError(null);
    setError(null);
    setSuccessMessage(null);
  }

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    clearErrors();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setEmailError('Enter a valid work email address.');
      return;
    }
    if (emailPassword.length < 8) {
      setEmailPasswordError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await onEmailSubmit(normalizedEmail, emailPassword, rememberEmail);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid email or password.';
      setError(msg);
      appToast.danger('Sign in failed', msg);
    } finally {
      setLoading(false);
    }
  }

  async function handlePhonePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    if (!onPhonePasswordSubmit) return;
    clearErrors();
    const fullPhone = combinePhoneNumber(phonePwdCountry, phonePwdLocal);
    if (!isValidE164Phone(fullPhone)) {
      setPhonePwdError('Enter a valid registered staff phone number.');
      return;
    }
    if (phonePassword.length < 8) {
      setPhonePasswordError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await onPhonePasswordSubmit(fullPhone, phonePassword, rememberPhone);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid phone number or password.';
      setError(msg);
      appToast.danger('Sign in failed', msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleSendOtpSubmit(e: FormEvent) {
    e.preventDefault();
    clearErrors();
    const fullPhone = combinePhoneNumber(otpCountry, otpLocal);
    if (!isValidE164Phone(fullPhone)) {
      setOtpPhoneError('Enter a valid registered staff phone number.');
      return;
    }
    setLoading(true);
    try {
      await onPhoneSubmit(fullPhone);
      if (onPhoneVerify) {
        setOtpSentTo(fullPhone);
        setSuccessMessage(`Verification code sent to ${fullPhone}.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send verification code.';
      setError(msg);
      appToast.danger('OTP request failed', msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <Tabs
        selectedKey={tab}
        onSelectionChange={(key) => {
          if (loading) return;
          clearErrors();
          setTab(String(key) as 'email-password' | 'phone-password' | 'phone-otp');
        }}
        className="w-full"
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Administrator sign-in methods" className="w-full">
            <Tabs.Tab id="email-password" className="flex-1 text-xs">
              Email &amp; Password
              <Tabs.Indicator />
            </Tabs.Tab>
            {onPhonePasswordSubmit ? (
              <Tabs.Tab id="phone-password" className="flex-1 text-xs">
                Phone &amp; Password
                <Tabs.Indicator />
              </Tabs.Tab>
            ) : null}
            <Tabs.Tab id="phone-otp" className="flex-1 text-xs">
              Phone OTP
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel id="email-password" className="pt-4">
          <Form
            validationBehavior="aria"
            onSubmit={handleEmailSubmit}
            className="animate-auth-enter flex w-full flex-col gap-4"
          >
            <AuthErrorMessage message={error} />
            <AppInput
              name="email"
              type="email"
              label="Email"
              placeholder="Email"
              autoComplete="email"
              isRequired
              isDisabled={loading}
              value={email}
              error={emailError}
              onChange={(val) => {
                setEmail(val);
                if (emailError) setEmailError(null);
                if (error) setError(null);
              }}
            />
            <PasswordInput
              value={emailPassword}
              placeholder="Enter your password"
              onChange={(val) => {
                setEmailPassword(val);
                if (emailPasswordError) setEmailPasswordError(null);
                if (error) setError(null);
              }}
              error={emailPasswordError}
              isRequired
              isDisabled={loading}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Checkbox
                name="rememberEmail"
                isSelected={rememberEmail}
                onChange={setRememberEmail}
                isDisabled={loading}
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
              className="w-full"
            >
              Sign In
            </AppButton>
          </Form>
        </Tabs.Panel>

        {onPhonePasswordSubmit ? (
          <Tabs.Panel id="phone-password" className="pt-4">
            <Form
              validationBehavior="aria"
              onSubmit={handlePhonePasswordSubmit}
              className="animate-auth-enter flex w-full flex-col gap-4"
            >
              <AuthErrorMessage message={error} />
              <AuthPhoneField
                name="staffPhonePassword"
                label="Staff Phone Number"
                countryId={phonePwdCountry}
                onCountryChange={(id) => {
                  setPhonePwdCountry(id);
                  if (phonePwdError) setPhonePwdError(null);
                }}
                phoneNumber={phonePwdLocal}
                onPhoneChange={(val) => {
                  setPhonePwdLocal(val);
                  if (phonePwdError) setPhonePwdError(null);
                  if (error) setError(null);
                }}
                error={phonePwdError}
                isDisabled={loading}
              />
              <PasswordInput
                name="staffPassword"
                value={phonePassword}
                placeholder="Enter your password"
                onChange={(val) => {
                  setPhonePassword(val);
                  if (phonePasswordError) setPhonePasswordError(null);
                  if (error) setError(null);
                }}
                error={phonePasswordError}
                isRequired
                isDisabled={loading}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Checkbox
                  name="rememberPhone"
                  isSelected={rememberPhone}
                  onChange={setRememberPhone}
                  isDisabled={loading}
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
                className="w-full"
              >
                Sign In
              </AppButton>
            </Form>
          </Tabs.Panel>
        ) : null}

        <Tabs.Panel id="phone-otp" className="pt-4">
          {otpSentTo && onPhoneVerify ? (
            <div className="animate-auth-enter flex flex-col gap-4">
              <AuthSuccessMessage message={successMessage} />
              <OTPVerificationForm
                phoneNumber={otpSentTo}
                onVerify={(code) => onPhoneVerify(otpSentTo, code)}
                onResend={async () => {
                  await onPhoneSubmit(otpSentTo);
                  setSuccessMessage(`A new verification code was sent to ${otpSentTo}.`);
                }}
                onChangeNumber={() => {
                  setOtpSentTo(null);
                  setSuccessMessage(null);
                  setError(null);
                }}
              />
            </div>
          ) : (
            <Form
              validationBehavior="aria"
              onSubmit={handleSendOtpSubmit}
              className="animate-auth-enter flex w-full flex-col gap-4"
            >
              <AuthErrorMessage message={error} />
              <AuthPhoneField
                name="staffPhoneOtp"
                label="Staff Phone Number"
                countryId={otpCountry}
                onCountryChange={(id) => {
                  setOtpCountry(id);
                  if (otpPhoneError) setOtpPhoneError(null);
                }}
                phoneNumber={otpLocal}
                onPhoneChange={(val) => {
                  setOtpLocal(val);
                  if (otpPhoneError) setOtpPhoneError(null);
                  if (error) setError(null);
                }}
                description="Use your registered administrator phone number."
                error={otpPhoneError}
                isDisabled={loading}
              />
              <AuthInfoAlert message="We will send a 6-digit verification code via SMS." />
              <AppButton
                type="submit"
                variant="primary"
                isLoading={loading}
                loadingText="Sending OTP..."
                className="w-full"
              >
                Send OTP
              </AppButton>
            </Form>
          )}
        </Tabs.Panel>
      </Tabs>
    </div>
  );
}

export interface PhoneNumberFormProps {
  initialPhone?: string;
  submitLabel?: string;
  description?: string;
  onSubmit: (phoneNumber: string) => Promise<void>;
}

export function PhoneNumberForm({
  initialPhone = '',
  submitLabel = 'Send Verification Code',
  description = "We'll send a 6-digit OTP via SMS.",
  onSubmit,
}: PhoneNumberFormProps) {
  const initialParts = splitInitialPhone(initialPhone);
  const [countryId, setCountryId] = useState(initialParts.countryId);
  const [phoneNumber, setPhoneNumber] = useState(initialParts.localNumber);
  const [loading, setLoading] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const fullPhone = combinePhoneNumber(countryId, phoneNumber);
    setFieldError(null);
    setError(null);

    if (!isValidE164Phone(fullPhone)) {
      setFieldError('Enter a valid mobile number (7 to 15 digits with country code).');
      return;
    }
    setLoading(true);
    try {
      await onSubmit(fullPhone);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send verification code';
      setError(msg);
      appToast.danger('OTP request failed', msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Form validationBehavior="aria" onSubmit={handleSubmit} className="flex w-full flex-col gap-4">
      <AuthErrorMessage message={error} />
      <AuthPhoneField
        countryId={countryId}
        onCountryChange={(id) => {
          setCountryId(id);
          if (fieldError) setFieldError(null);
        }}
        phoneNumber={phoneNumber}
        onPhoneChange={(val) => {
          setPhoneNumber(val);
          if (fieldError) setFieldError(null);
          if (error) setError(null);
        }}
        description={description}
        error={fieldError}
        isDisabled={loading}
      />
      <AppButton
        type="submit"
        variant="primary"
        isLoading={loading}
        loadingText="Sending OTP..."
        className="w-full"
      >
        {submitLabel}
      </AppButton>
    </Form>
  );
}

export interface EmailPasswordFormProps {
  submitLabel?: string;
  onSubmit: (email: string, password: string) => Promise<void>;
}

export function EmailPasswordForm({ submitLabel = 'Sign In', onSubmit }: EmailPasswordFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid administrator email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onSubmit(trimmedEmail, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Form onSubmit={handleSubmit} className="flex w-full flex-col gap-4">
      <AuthErrorMessage message={error} />
      <AppInput
        name="email"
        type="email"
        label="Email"
        placeholder="Email"
        autoComplete="email"
        isRequired
        isDisabled={loading}
        value={email}
        onChange={setEmail}
      />
      <PasswordInput value={password} onChange={setPassword} isRequired isDisabled={loading} />
      <AppButton
        type="submit"
        variant="primary"
        isLoading={loading}
        loadingText="Signing in..."
        className="w-full"
      >
        {submitLabel}
      </AppButton>
    </Form>
  );
}

export interface ResendOTPButtonProps {
  cooldownSeconds?: number;
  onResend: () => Promise<void>;
}

export function ResendOTPButton({ cooldownSeconds = 30, onResend }: ResendOTPButtonProps) {
  const [secondsLeft, setSecondsLeft] = useState(cooldownSeconds);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  async function handleResend() {
    setResending(true);
    try {
      await onResend();
      setSecondsLeft(cooldownSeconds);
    } finally {
      setResending(false);
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      isDisabled={secondsLeft > 0 || resending}
      onPress={() => void handleResend()}
    >
      {resending ? 'Sending...' : secondsLeft > 0 ? `Resend OTP in ${secondsLeft}s` : 'Resend OTP'}
    </Button>
  );
}

export interface OTPVerificationFormProps {
  phoneNumber: string;
  submitLabel?: string;
  onVerify: (code: string) => Promise<void>;
  onResend?: () => Promise<void>;
  onChangeNumber?: () => void;
}

export function OTPVerificationForm({
  phoneNumber,
  submitLabel = 'Verify & Continue',
  onVerify,
  onResend,
  onChangeNumber,
}: OTPVerificationFormProps) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = code.trim();
    if (trimmed.length !== 6) {
      setError('Enter the complete 6-digit verification code.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onVerify(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired verification code');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Form onSubmit={handleSubmit} className="flex w-full flex-col gap-5">
      <AuthErrorMessage message={error} />
      <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-secondary/70 px-3.5 py-2.5 text-xs">
        <span className="text-muted">Verification code sent to</span>
        <span className="font-semibold text-foreground tabular-nums">{phoneNumber}</span>
      </div>
      <div className="flex justify-center">
        <OtpInput value={code} onChange={setCode} isDisabled={loading} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {onChangeNumber ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            isDisabled={loading}
            onPress={onChangeNumber}
          >
            Change Phone Number
          </Button>
        ) : (
          <span />
        )}
        {onResend ? <ResendOTPButton onResend={onResend} /> : null}
      </div>
      <AppButton
        type="submit"
        variant="primary"
        isLoading={loading}
        loadingText="Verifying..."
        isDisabled={code.trim().length !== 6}
        className="w-full"
      >
        {submitLabel}
      </AppButton>
    </Form>
  );
}

export interface ProfileCompletionFormProps {
  phoneNumber?: string | null;
  initialName?: string;
  initialEmail?: string;
  requireAddress?: boolean;
  submitLabel?: string;
  onSubmit: (values: {
    displayName: string;
    contactEmail?: string;
    addressLine1?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    latitude?: number;
    longitude?: number;
  }) => Promise<void>;
}

export function ProfileCompletionForm({
  phoneNumber,
  initialName = '',
  initialEmail = '',
  requireAddress = false,
  submitLabel = 'Complete Profile',
  onSubmit,
}: ProfileCompletionFormProps) {
  const [displayName, setDisplayName] = useState(initialName);
  const [contactEmail, setContactEmail] = useState(initialEmail);
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDetectLocation() {
    setLocating(true);
    setError(null);
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        setError('Unable to detect GPS location. Enter your address manually.');
        return;
      }
      setCoordinates({ latitude: detected.latitude, longitude: detected.longitude });
      if (detected.addressLine1) setAddressLine1(detected.addressLine1);
      if (detected.city) setCity(detected.city);
      if (detected.state) setState(detected.state);
      if (detected.postalCode) setPostalCode(detected.postalCode);
      appToast.success('Location detected', detected.city || detected.displayName);
    } finally {
      setLocating(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (requireAddress && addressLine1.trim().length < 3) {
      setError('Please enter your street address.');
      return;
    }
    if (requireAddress && !city.trim()) {
      setError('Please enter your city.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      let resolvedCoords = coordinates;
      if (requireAddress && !resolvedCoords) {
        const geocoded = await resolveCoordinatesFromAddress({
          addressLine1,
          city,
          state,
          postalCode,
        });
        if (geocoded) {
          resolvedCoords = { latitude: geocoded.latitude, longitude: geocoded.longitude };
          setCoordinates(resolvedCoords);
        }
      }
      if (requireAddress && !resolvedCoords) {
        setError('Could not resolve coordinates for this address. Use Current GPS or refine your address.');
        return;
      }
      await onSubmit({
        displayName: displayName.trim(),
        contactEmail: contactEmail.trim() || undefined,
        ...(requireAddress
          ? {
              addressLine1: addressLine1.trim(),
              city: city.trim(),
              state: state.trim(),
              postalCode: postalCode.trim(),
              latitude: resolvedCoords?.latitude,
              longitude: resolvedCoords?.longitude,
            }
          : {}),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Form onSubmit={handleSubmit} className="flex w-full flex-col gap-4">
      <AuthErrorMessage message={error} />
      {phoneNumber ? (
        <AppInput
          name="phoneNumber"
          label="Verified Phone"
          value={phoneNumber}
          onChange={() => undefined}
          isDisabled
        />
      ) : null}
      <AppInput
        name="displayName"
        label="Full Name"
        placeholder="Enter your full name"
        isRequired
        isDisabled={loading}
        value={displayName}
        onChange={setDisplayName}
      />
      <AppInput
        name="contactEmail"
        type="email"
        label="Email (Optional)"
        placeholder="you@example.com"
        isDisabled={loading}
        value={contactEmail}
        onChange={setContactEmail}
      />
      {requireAddress ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">Delivery Address</span>
            <AppButton
              size="sm"
              variant="secondary"
              isLoading={locating}
              loadingText="Locating..."
              isDisabled={loading}
              onPress={() => void handleDetectLocation()}
            >
              Use Current GPS
            </AppButton>
          </div>
          <AppInput
            name="addressLine1"
            label="Default Address"
            placeholder="Enter street address or landmark"
            isRequired
            isDisabled={loading}
            value={addressLine1}
            onChange={(val) => {
              setAddressLine1(val);
              setCoordinates(null);
            }}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <AppInput
              name="city"
              label="City"
              placeholder="Enter city"
              isRequired
              isDisabled={loading}
              value={city}
              onChange={(val) => {
                setCity(val);
                setCoordinates(null);
              }}
            />
            <AppInput
              name="state"
              label="State"
              placeholder="Enter state"
              isRequired
              isDisabled={loading}
              value={state}
              onChange={(val) => {
                setState(val);
                setCoordinates(null);
              }}
            />
            <AppInput
              name="postalCode"
              label="Postal Code"
              placeholder="Postal code"
              isRequired
              isDisabled={loading}
              value={postalCode}
              onChange={setPostalCode}
            />
          </div>
          {coordinates ? (
            <MapPreview
              point={coordinates}
              label={[addressLine1, city].filter(Boolean).join(', ') || 'Pinned Address'}
              compact
            />
          ) : null}
        </>
      ) : null}
      <AppButton
        type="submit"
        variant="primary"
        isLoading={loading}
        loadingText="Saving..."
        className="mt-1 w-full"
      >
        {submitLabel}
      </AppButton>
    </Form>
  );
}
