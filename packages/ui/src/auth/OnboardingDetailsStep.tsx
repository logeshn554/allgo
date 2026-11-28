'use client';

import {
  CheckmarkCircle02Icon,
  Location01Icon,
  Mail01Icon,
  Navigation03Icon,
  SmartPhone01Icon,
  User02Icon,
} from '@hugeicons/core-free-icons';
import type React from 'react';
import { useEffect, useState } from 'react';
import { Badge } from '../components/badge';
import { Button } from '../components/button';
import { Checkbox } from '../components/checkbox';
import { Field, FieldError, FieldLabel } from '../components/field';
import { Input } from '../components/input';
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from '../components/input-otp';
import { Label } from '../components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/select';
import { Separator } from '../components/separator';
import { HugeiconsIcon } from '../icons';
import { isValidIndianPincode, normalizeEmail, normalizePhone } from './identifier';

export interface OnboardingUser {
  id: string;
  phone?: string;
  email?: string | null;
  fullName?: string | null;
  handle?: string | null;
  isAutoName?: boolean;
}

interface OnboardingDetailsStepProps {
  user: OnboardingUser;
  hasExistingAddress: boolean;
  collectDeliveryAddress: boolean;
  apiCall: <T>(path: string, init?: RequestInit) => Promise<T>;
  onError: (msg: string | null) => void;
  onInfo: (msg: string | null) => void;
  onComplete: (updatedUser: OnboardingUser) => void;
  formId?: string;
  hideActions?: boolean;
  onSavingChange?: (saving: boolean) => void;
}

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

function matchIndianState(rawState?: string | null): string | null {
  if (!rawState) return null;
  const cleaned = rawState.trim().toLowerCase();
  if (cleaned.includes('delhi')) return 'Delhi';
  if (cleaned === 'orissa') return 'Odisha';
  if (cleaned === 'pondicherry') return 'Puducherry';
  return INDIAN_STATES.find((st) => st.toLowerCase() === cleaned) || null;
}

export function OnboardingDetailsStep({
  user,
  hasExistingAddress,
  collectDeliveryAddress,
  apiCall,
  onError,
  onInfo,
  onComplete,
  formId,
  hideActions = false,
  onSavingChange,
}: OnboardingDetailsStepProps) {
  const [fullName, setFullName] = useState(user.fullName?.trim() || '');
  const [handle, setHandle] = useState(user.handle?.trim() || '');
  const [handleStatus, setHandleStatus] = useState<{
    checking: boolean;
    available?: boolean;
    reason?: string;
  }>({ checking: false });
  const [email, setEmail] = useState(user.email?.trim() || '');
  const [emailVerified, setEmailVerified] = useState(Boolean(user.email?.trim()));
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  const [phone, setPhone] = useState(user.phone?.trim() || '');
  const [phoneVerified, setPhoneVerified] = useState(Boolean(user.phone?.trim()));
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [verifyingPhone, setVerifyingPhone] = useState(false);

  // Amazon / Flipkart style delivery address fields
  const showAddressSection = collectDeliveryAddress && !hasExistingAddress;
  const [addressLabel, setAddressLabel] = useState<'HOME' | 'WORK' | 'OTHER'>('HOME');
  const [pincode, setPincode] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [latitude, setLatitude] = useState<number>(13.0827);
  const [longitude, setLongitude] = useState<number>(80.2707);
  const [isDefault, setIsDefault] = useState(true);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<
      Record<
        'fullName' | 'handle' | 'email' | 'phone' | 'pincode' | 'city' | 'addressLine1',
        string
      >
    >
  >({});

  const clearFieldError = (
    field: 'fullName' | 'handle' | 'email' | 'phone' | 'pincode' | 'city' | 'addressLine1',
  ) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  useEffect(() => {
    const cleaned = handle.trim().replace(/^@+/, '').toLowerCase();
    const initial = (user.handle || '').trim().toLowerCase();
    if (!cleaned || cleaned === initial) {
      setHandleStatus({ checking: false });
      return;
    }
    let cancelled = false;
    setHandleStatus({ checking: true });
    const timer = setTimeout(async () => {
      try {
        const res = await apiCall<{ available: boolean; normalized: string; reason?: string }>(
          `/v1/users/handle/available?handle=${encodeURIComponent(cleaned)}&excludeUserId=${encodeURIComponent(user.id)}`,
        );
        if (!cancelled) {
          setHandleStatus({
            checking: false,
            available: res.available,
            reason: res.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setHandleStatus({ checking: false });
        }
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [handle, user.handle, user.id, apiCall]);

  const handleSendPhoneOtp = async () => {
    onError(null);
    onInfo(null);
    const normalized = normalizePhone(phone);
    if (!normalized) {
      onError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setVerifyingPhone(true);
    try {
      await apiCall('/v1/auth/identities/phone/send', {
        method: 'POST',
        body: JSON.stringify({ phone: normalized }),
      });
      setPhone(normalized);
      setPhoneOtpSent(true);
      setPhoneOtpCode('');
      onInfo(`We sent a 6-digit verification code to ${normalized}`);
    } catch (err: any) {
      onError(err?.message || 'Unable to send mobile verification code.');
    } finally {
      setVerifyingPhone(false);
    }
  };

  const handleVerifyPhoneOtp = async (codeOverride?: string) => {
    const code = (codeOverride ?? phoneOtpCode).trim();
    if (!/^\d{6}$/.test(code)) {
      onError('Enter the 6-digit mobile verification code.');
      return;
    }
    onError(null);
    setVerifyingPhone(true);
    try {
      await apiCall('/v1/auth/identities/phone/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, code }),
      });
      setPhoneVerified(true);
      setPhoneOtpSent(false);
      onInfo('Mobile number verified and linked to your account.');
    } catch (err: any) {
      onError(err?.message || 'Invalid mobile verification code.');
    } finally {
      setVerifyingPhone(false);
    }
  };

  const handleSendEmailOtp = async () => {
    onError(null);
    onInfo(null);
    const normalized = normalizeEmail(email);
    if (!normalized) {
      onError('Enter a valid email address.');
      return;
    }
    setVerifyingEmail(true);
    try {
      await apiCall('/v1/auth/identities/email/send', {
        method: 'POST',
        body: JSON.stringify({ email: normalized }),
      });
      setEmail(normalized);
      setEmailOtpSent(true);
      setEmailOtpCode('');
      onInfo(`We sent a 6-digit verification code to ${normalized}`);
    } catch (err: any) {
      onError(err?.message || 'Unable to send email verification code.');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleVerifyEmailOtp = async (codeOverride?: string) => {
    const code = (codeOverride ?? emailOtpCode).trim();
    if (!/^\d{6}$/.test(code)) {
      onError('Enter the 6-digit email verification code.');
      return;
    }
    onError(null);
    setVerifyingEmail(true);
    try {
      await apiCall('/v1/auth/identities/email/verify', {
        method: 'POST',
        body: JSON.stringify({ email, code }),
      });
      setEmailVerified(true);
      setEmailOtpSent(false);
      onInfo('Email address verified and linked to your account.');
    } catch (err: any) {
      onError(err?.message || 'Invalid email verification code.');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleDetectLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      onError('Location access is not supported in this browser.');
      return;
    }
    onError(null);
    setDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);

        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`,
          );
          if (resp.ok) {
            const data = await resp.json();
            const addr = data?.address || {};
            if (addr.postcode && /^\d{6}$/.test(String(addr.postcode).trim())) {
              setPincode(String(addr.postcode).trim());
            }
            const detectedCity = addr.city || addr.town || addr.village || addr.county || '';
            if (detectedCity) setCity(detectedCity);
            const matchedState = matchIndianState(addr.state);
            if (matchedState) setStateName(matchedState);
            const area = [addr.suburb, addr.neighbourhood, addr.road].filter(Boolean).join(', ');
            if (area && !addressLine2) setAddressLine2(area);
          }
          onInfo('Current GPS location captured.');
        } catch {
          onInfo('GPS coordinates captured. Please confirm your address fields below.');
        } finally {
          setDetectingLocation(false);
        }
      },
      () => {
        setDetectingLocation(false);
        onError('Unable to access your location. Please enter your delivery address manually.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSubmit = async (e: React.FormEvent, skipAddress = false) => {
    e.preventDefault();
    onError(null);
    const nextErrors: Partial<
      Record<
        'fullName' | 'handle' | 'email' | 'phone' | 'pincode' | 'city' | 'addressLine1',
        string
      >
    > = {};

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      nextErrors.fullName = 'Please enter your full name.';
    }

    const cleanedHandle = handle.trim().replace(/^@+/, '').toLowerCase();
    if (cleanedHandle && handleStatus.available === false) {
      nextErrors.handle = handleStatus.reason || 'This @handle is unavailable.';
    }

    const normalizedEmailValue = email.trim() ? normalizeEmail(email) : null;
    if (email.trim() && !normalizedEmailValue) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    const normalizedPhoneValue = phone.trim() ? normalizePhone(phone) : null;
    if (phone.trim() && !normalizedPhoneValue) {
      nextErrors.phone = 'Please enter a valid 10-digit Indian mobile number.';
    }

    const shouldSaveAddress =
      showAddressSection &&
      !skipAddress &&
      Boolean(addressLine1.trim() || pincode.trim() || city.trim());

    if (showAddressSection && !skipAddress) {
      if (!pincode.trim() || !isValidIndianPincode(pincode)) {
        nextErrors.pincode = 'Enter a valid 6-digit delivery pincode.';
      }
      if (!addressLine1.trim()) {
        nextErrors.addressLine1 = 'Enter your Flat, House no., Building, or Apartment.';
      }
      if (!city.trim()) {
        nextErrors.city = 'Enter your Town or City.';
      }
      if (!normalizedPhoneValue && !nextErrors.phone) {
        nextErrors.phone = 'A valid mobile number is required for delivery updates.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      onError('Please fix the highlighted fields below.');
      return;
    }
    setFieldErrors({});

    setSaving(true);
    onSavingChange?.(true);
    try {
      const profilePayload: Record<string, string> = {
        fullName: trimmedName,
      };
      if (cleanedHandle && cleanedHandle !== (user.handle || '').toLowerCase()) {
        profilePayload.handle = cleanedHandle;
      }
      if (normalizedEmailValue && !user.email) {
        profilePayload.email = normalizedEmailValue;
      }

      await apiCall('/v1/users/profile', {
        method: 'PATCH',
        body: JSON.stringify(profilePayload),
      });

      if (shouldSaveAddress) {
        await apiCall('/v1/addresses', {
          method: 'POST',
          body: JSON.stringify({
            label: addressLabel,
            recipientName: trimmedName,
            recipientPhone: normalizedPhoneValue,
            addressLine1: addressLine1.trim(),
            addressLine2: addressLine2.trim() || undefined,
            landmark: landmark.trim() || undefined,
            city: city.trim(),
            state: stateName.trim() || 'Tamil Nadu',
            postalCode: pincode.trim(),
            latitude,
            longitude,
            isDefault,
          }),
        });
      }

      onComplete({
        ...user,
        fullName: trimmedName,
        handle: cleanedHandle || user.handle,
        isAutoName: false,
        email: normalizedEmailValue || user.email,
        phone: normalizedPhoneValue || user.phone,
      });
    } catch (err: any) {
      onError(err?.message || 'Unable to save your details. Please try again.');
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  return (
    <form id={formId} onSubmit={(e) => handleSubmit(e, false)} noValidate className="space-y-4">
      <Field data-invalid={Boolean(fieldErrors.fullName)}>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="onboard-full-name">
            Full Name <span className="text-destructive">*</span>
          </FieldLabel>
          {user.isAutoName && (
            <Badge variant="secondary" className="h-5 px-2 text-[10px]">
              Auto-generated — feel free to customize
            </Badge>
          )}
        </div>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
            <HugeiconsIcon icon={User02Icon} strokeWidth={2} className="size-4" />
          </span>
          <Input
            id="onboard-full-name"
            value={fullName}
            aria-invalid={Boolean(fieldErrors.fullName)}
            onChange={(e) => {
              setFullName(e.target.value);
              clearFieldError('fullName');
            }}
            placeholder="First and last name"
            autoComplete="name"
            className="pl-9"
            disabled={saving}
          />
        </div>
        {fieldErrors.fullName && <FieldError>{fieldErrors.fullName}</FieldError>}
      </Field>

      <Field data-invalid={Boolean(fieldErrors.handle)}>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="onboard-handle">Public @handle</FieldLabel>
          {handleStatus.checking && (
            <span className="text-[11px] text-muted-foreground">Checking...</span>
          )}
          {!handleStatus.checking && handleStatus.available === true && (
            <Badge variant="secondary" className="h-5 px-2 text-[10px] text-emerald-700">
              Available
            </Badge>
          )}
          {!handleStatus.checking && handleStatus.available === false && (
            <Badge variant="destructive" className="h-5 px-2 text-[10px]">
              Unavailable
            </Badge>
          )}
        </div>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground">
            @
          </span>
          <Input
            id="onboard-handle"
            value={handle}
            aria-invalid={Boolean(fieldErrors.handle)}
            onChange={(e) => {
              setHandle(e.target.value.replace(/^@+/, '').toLowerCase());
              clearFieldError('handle');
            }}
            placeholder="swift-panda-4821"
            className="pl-8"
            disabled={saving}
          />
        </div>
        {fieldErrors.handle ? (
          <FieldError>{fieldErrors.handle}</FieldError>
        ) : (
          handleStatus.available === false &&
          handleStatus.reason && <FieldError>{handleStatus.reason}</FieldError>
        )}
      </Field>

      <Field data-invalid={Boolean(fieldErrors.email)}>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="onboard-email">Email Address</FieldLabel>
          {emailVerified && (
            <Badge variant="secondary" className="h-5 gap-1 px-2 text-[10px] text-emerald-700">
              <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-3" />
              Verified
            </Badge>
          )}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
              <HugeiconsIcon icon={Mail01Icon} strokeWidth={2} className="size-4" />
            </span>
            <Input
              id="onboard-email"
              type="email"
              value={email}
              aria-invalid={Boolean(fieldErrors.email)}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError('email');
                if (emailVerified && e.target.value.trim() !== (user.email || '')) {
                  setEmailVerified(false);
                }
              }}
              autoComplete="email"
              className="pl-9"
              disabled={saving || verifyingEmail || Boolean(user.email)}
            />
          </div>
          {!emailVerified && email.trim() && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={verifyingEmail || saving}
              onClick={handleSendEmailOtp}
              className="shrink-0"
            >
              {verifyingEmail ? 'Sending...' : emailOtpSent ? 'Resend' : 'Verify'}
            </Button>
          )}
        </div>
        {fieldErrors.email && <FieldError>{fieldErrors.email}</FieldError>}
        {emailOtpSent && !emailVerified && (
          <div className="rounded-xl border bg-muted/40 p-3 space-y-2">
            <Label className="text-xs">Enter 6-digit email verification code</Label>
            <div className="flex items-center justify-between gap-2">
              <InputOTP
                maxLength={6}
                value={emailOtpCode}
                onChange={(val) => {
                  const digits = val.replace(/\D/g, '').slice(0, 6);
                  setEmailOtpCode(digits);
                  if (digits.length === 6) handleVerifyEmailOtp(digits);
                }}
                disabled={verifyingEmail}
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
              <Button
                type="button"
                size="sm"
                disabled={verifyingEmail || emailOtpCode.length < 6}
                onClick={() => handleVerifyEmailOtp()}
              >
                Verify
              </Button>
            </div>
          </div>
        )}
      </Field>

      <Field data-invalid={Boolean(fieldErrors.phone)}>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="onboard-phone">
            Mobile Number {showAddressSection && <span className="text-destructive">*</span>}
          </FieldLabel>
          {phoneVerified && (
            <Badge variant="secondary" className="h-5 gap-1 px-2 text-[10px] text-emerald-700">
              <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-3" />
              Verified
            </Badge>
          )}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
              <HugeiconsIcon icon={SmartPhone01Icon} strokeWidth={2} className="size-4" />
            </span>
            <Input
              id="onboard-phone"
              type="tel"
              value={phone}
              aria-invalid={Boolean(fieldErrors.phone)}
              onChange={(e) => {
                setPhone(e.target.value);
                clearFieldError('phone');
                if (phoneVerified && e.target.value.trim() !== (user.phone || '')) {
                  setPhoneVerified(false);
                }
              }}
              autoComplete="tel"
              className="pl-9"
              disabled={saving || verifyingPhone || Boolean(user.phone)}
            />
          </div>
          {!phoneVerified && phone.trim() && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={verifyingPhone || saving}
              onClick={handleSendPhoneOtp}
              className="shrink-0"
            >
              {verifyingPhone ? 'Sending...' : phoneOtpSent ? 'Resend' : 'Verify OTP'}
            </Button>
          )}
        </div>
        {fieldErrors.phone && <FieldError>{fieldErrors.phone}</FieldError>}
        {phoneOtpSent && !phoneVerified && (
          <div className="rounded-xl border bg-muted/40 p-3 space-y-2">
            <Label className="text-xs">Enter 6-digit SMS verification code</Label>
            <div className="flex items-center justify-between gap-2">
              <InputOTP
                maxLength={6}
                value={phoneOtpCode}
                onChange={(val) => {
                  const digits = val.replace(/\D/g, '').slice(0, 6);
                  setPhoneOtpCode(digits);
                  if (digits.length === 6) handleVerifyPhoneOtp(digits);
                }}
                disabled={verifyingPhone}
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
              <Button
                type="button"
                size="sm"
                disabled={verifyingPhone || phoneOtpCode.length < 6}
                onClick={() => handleVerifyPhoneOtp()}
              >
                Verify
              </Button>
            </div>
          </div>
        )}
      </Field>

      {showAddressSection && (
        <>
          <Separator />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <HugeiconsIcon
                  icon={Location01Icon}
                  strokeWidth={2}
                  className="size-4 text-primary"
                />
                <span className="text-sm font-semibold">Delivery Location</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDetectLocation}
                disabled={detectingLocation || saving}
                className="h-7 gap-1.5 text-xs"
              >
                <HugeiconsIcon icon={Navigation03Icon} strokeWidth={2} className="size-3.5" />
                {detectingLocation ? 'Detecting...' : 'Use current location'}
              </Button>
            </div>

            <div className="flex gap-1.5">
              {(['HOME', 'WORK', 'OTHER'] as const).map((lbl) => (
                <Button
                  key={lbl}
                  type="button"
                  size="sm"
                  variant={addressLabel === lbl ? 'default' : 'outline'}
                  onClick={() => setAddressLabel(lbl)}
                  className="h-7 px-3 text-xs"
                >
                  {lbl === 'HOME' ? 'Home' : lbl === 'WORK' ? 'Work' : 'Other'}
                </Button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Field data-invalid={Boolean(fieldErrors.pincode)}>
                <FieldLabel htmlFor="onboard-pincode" className="text-xs">
                  Pincode <span className="text-destructive">*</span>
                </FieldLabel>
                <Input
                  id="onboard-pincode"
                  value={pincode}
                  aria-invalid={Boolean(fieldErrors.pincode)}
                  onChange={(e) => {
                    setPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    clearFieldError('pincode');
                  }}
                  placeholder="6 digits [0-9]"
                  inputMode="numeric"
                  disabled={saving}
                />
                {fieldErrors.pincode && (
                  <FieldError className="text-xs">{fieldErrors.pincode}</FieldError>
                )}
              </Field>
              <Field data-invalid={Boolean(fieldErrors.city)}>
                <FieldLabel htmlFor="onboard-city" className="text-xs">
                  Town / City <span className="text-destructive">*</span>
                </FieldLabel>
                <Input
                  id="onboard-city"
                  value={city}
                  aria-invalid={Boolean(fieldErrors.city)}
                  onChange={(e) => {
                    setCity(e.target.value);
                    clearFieldError('city');
                  }}
                  placeholder="e.g. Chennai"
                  disabled={saving}
                />
                {fieldErrors.city && (
                  <FieldError className="text-xs">{fieldErrors.city}</FieldError>
                )}
              </Field>
            </div>

            <Field data-invalid={Boolean(fieldErrors.addressLine1)}>
              <FieldLabel htmlFor="onboard-addr1" className="text-xs">
                Flat, House no., Building, Apartment <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="onboard-addr1"
                value={addressLine1}
                aria-invalid={Boolean(fieldErrors.addressLine1)}
                onChange={(e) => {
                  setAddressLine1(e.target.value);
                  clearFieldError('addressLine1');
                }}
                placeholder="Door no., floor, building name"
                disabled={saving}
              />
              {fieldErrors.addressLine1 && (
                <FieldError className="text-xs">{fieldErrors.addressLine1}</FieldError>
              )}
            </Field>

            <div className="space-y-1.5">
              <Label htmlFor="onboard-addr2" className="text-xs">
                Area, Street, Sector, Village
              </Label>
              <Input
                id="onboard-addr2"
                value={addressLine2}
                onChange={(e) => setAddressLine2(e.target.value)}
                placeholder="Street name, locality"
                disabled={saving}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="onboard-landmark" className="text-xs">
                  Landmark
                </Label>
                <Input
                  id="onboard-landmark"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g. Near Apollo Hospital"
                  disabled={saving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="onboard-state" className="text-xs">
                  State
                </Label>
                <Select
                  value={stateName}
                  onValueChange={(val) => {
                    if (val) setStateName(val);
                  }}
                  disabled={saving}
                >
                  <SelectTrigger id="onboard-state" className="w-full">
                    <SelectValue placeholder="Select state" />
                  </SelectTrigger>
                  <SelectContent>
                    {INDIAN_STATES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {st}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
              <Checkbox
                checked={isDefault}
                onCheckedChange={(checked) => setIsDefault(Boolean(checked))}
              />
              <span>Make this my default delivery address</span>
            </label>
          </div>
        </>
      )}

      {!hideActions && (
        <div className="space-y-2 pt-1">
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? 'Saving details...' : 'Save & Continue'}
          </Button>
          {showAddressSection && (
            <Button
              type="button"
              variant="ghost"
              className="w-full text-xs text-muted-foreground"
              disabled={saving}
              onClick={(e) => handleSubmit(e, true)}
            >
              Skip delivery address for now
            </Button>
          )}
        </div>
      )}
    </form>
  );
}
