'use client';

import { customerApi } from '@/lib/api';
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertTitle,
  Avatar,
  AvatarFallback,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Field,
  FieldError,
  FieldLabel,
  HugeiconsIcon,
  Input,
  KnownDevicesCard,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Spinner,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@allgo/ui';
import {
  Cancel01Icon,
  Car01Icon,
  CheckmarkCircle02Icon,
  Location01Icon,
  Navigation03Icon,
  PackageIcon,
  ShoppingCart01Icon,
  UserIcon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import type React from 'react';
import { useCallback, useEffect, useState } from 'react';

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

export default function CustomerAccountPage() {
  const [user, setUser] = useState<any>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [isPublicProfile, setIsPublicProfile] = useState(true);
  const [handleCheck, setHandleCheck] = useState<{
    checking: boolean;
    available?: boolean;
    reason?: string;
  }>({ checking: false });
  const [email, setEmail] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New Address Form
  const [label, setLabel] = useState('Home');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Tamil Nadu');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState(13.0827);
  const [longitude, setLongitude] = useState(80.2707);
  const [savingAddr, setSavingAddr] = useState(false);
  const [capturingGps, setCapturingGps] = useState(false);
  const [deleteAddrTarget, setDeleteAddrTarget] = useState<any | null>(null);
  const [deletingAddr, setDeletingAddr] = useState(false);
  const [profileErrors, setProfileErrors] = useState<
    Partial<Record<'fullName' | 'handle' | 'email', string>>
  >({});
  const [addrFieldErrors, setAddrFieldErrors] = useState<
    Partial<Record<'recipientPhone' | 'addressLine1' | 'postalCode', string>>
  >({});

  const loadAccount = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [me, addrList] = await Promise.all([
        customerApi.getMe(),
        customerApi.listAddresses().catch(() => []),
      ]);
      setUser(me);
      setFullName(me?.fullName || '');
      setHandle(me?.handle || '');
      setBio(me?.bio || '');
      setIsPublicProfile(me?.isPublicProfile ?? true);
      setEmail(me?.email || '');
      setAddresses(Array.isArray(addrList) ? addrList : []);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  useEffect(() => {
    const cleaned = handle.trim().replace(/^@+/, '').toLowerCase();
    const current = (user?.handle || '').trim().toLowerCase();
    if (!cleaned || cleaned === current || !user?.id) {
      setHandleCheck({ checking: false });
      return;
    }
    let cancelled = false;
    setHandleCheck({ checking: true });
    const timer = setTimeout(async () => {
      try {
        const res = await customerApi.checkHandleAvailability(cleaned, user.id);
        if (!cancelled) {
          setHandleCheck({
            checking: false,
            available: res.available,
            reason: res.reason,
          });
        }
      } catch {
        if (!cancelled) setHandleCheck({ checking: false });
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [handle, user?.handle, user?.id]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    const nextErrors: Partial<Record<'fullName' | 'handle' | 'email', string>> = {};
    if (!fullName.trim()) {
      nextErrors.fullName = 'Please enter your full name.';
    }
    const cleanedHandle = handle.trim().replace(/^@+/, '').toLowerCase();
    if (cleanedHandle && handleCheck.available === false) {
      nextErrors.handle = handleCheck.reason || 'This @handle is unavailable.';
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setProfileErrors(nextErrors);
      return;
    }
    setProfileErrors({});
    setSavingProfile(true);
    try {
      const updated = await customerApi.updateProfile({
        fullName: fullName.trim() || undefined,
        handle:
          cleanedHandle && cleanedHandle !== (user?.handle || '').toLowerCase()
            ? cleanedHandle
            : undefined,
        bio: bio.trim(),
        isPublicProfile,
        email: email.trim() || undefined,
      });
      setUser(updated);
      setHandle(updated?.handle || cleanedHandle);
      setMessage('Profile updated successfully.');
      toast.add({
        title: 'Profile updated',
        description: 'Your personal details have been saved.',
        type: 'success',
        timeout: 3000,
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Location access is not supported by your browser.');
      return;
    }
    setCapturingGps(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setLatitude(lat);
          setLongitude(lng);
          const rev = await customerApi.reverseGeocode(lat, lng).catch(() => null);
          if (rev?.formattedAddress) {
            if (!addressLine2) setAddressLine2(rev.formattedAddress);
            const pinMatch = rev.formattedAddress.match(/\b([1-9]\d{5})\b/);
            if (pinMatch && !postalCode) setPostalCode(pinMatch[1]);
          }
          try {
            const resp = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`,
            );
            if (resp.ok) {
              const data = await resp.json();
              const addr = data?.address || {};
              if (addr.postcode && /^[1-9]\d{5}$/.test(String(addr.postcode).trim())) {
                setPostalCode(String(addr.postcode).trim());
              }
              const detectedCity = addr.city || addr.town || addr.village || addr.county || '';
              if (detectedCity) setCity(detectedCity);
              const matchedState = matchIndianState(addr.state);
              if (matchedState) setState(matchedState);
              const area = [addr.suburb, addr.neighbourhood, addr.road].filter(Boolean).join(', ');
              if (area) setAddressLine2(area);
            }
          } catch {}
          setMessage('GPS coordinates captured for this address.');
          toast.add({
            title: 'Location detected',
            description: 'GPS coordinates captured.',
            type: 'success',
            timeout: 2500,
          });
        } finally {
          setCapturingGps(false);
        }
      },
      () => {
        setCapturingGps(false);
        setError('Unable to access your GPS location. Please enter your address manually.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    const nextErrors: Partial<Record<'recipientPhone' | 'addressLine1' | 'postalCode', string>> =
      {};
    if (!addressLine1.trim()) {
      nextErrors.addressLine1 = 'Please enter Flat, House no., or Building.';
    }
    if (!/^[1-9]\d{5}$/.test(postalCode.trim())) {
      nextErrors.postalCode = 'Please enter a valid 6-digit Indian pincode.';
    }
    const phoneRaw = (recipientPhone.trim() || user?.phone || '').replace(/[\s\-()]/g, '');
    const normalizedPhone = /^[6-9]\d{9}$/.test(phoneRaw)
      ? `+91${phoneRaw}`
      : /^91[6-9]\d{9}$/.test(phoneRaw)
        ? `+${phoneRaw}`
        : /^\+91[6-9]\d{9}$/.test(phoneRaw)
          ? phoneRaw
          : '';
    if (!normalizedPhone && !user?.phone) {
      nextErrors.recipientPhone = 'Enter a valid 10-digit Indian mobile number.';
    } else if (!normalizedPhone) {
      setError('Please enter a valid 10-digit Indian mobile number for delivery updates.');
      return;
    }
    if (Object.keys(nextErrors).length > 0) {
      setAddrFieldErrors(nextErrors);
      return;
    }
    setAddrFieldErrors({});
    setSavingAddr(true);
    try {
      await customerApi.createAddress({
        label,
        recipientName: fullName.trim() || user?.fullName || 'Customer',
        recipientPhone: normalizedPhone,
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim() || undefined,
        city: city.trim() || undefined,
        state: state.trim() || undefined,
        postalCode: postalCode.trim(),
        latitude,
        longitude,
        isDefault: addresses.length === 0,
      });
      setAddressLine1('');
      setAddressLine2('');
      setCity('');
      setPostalCode('');
      setRecipientPhone('');
      await loadAccount();
      setMessage('Delivery address saved.');
      toast.add({
        title: 'Address saved',
        description: 'Added to your saved delivery addresses.',
        type: 'success',
        timeout: 3000,
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to save address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const userInitials = (user?.fullName || user?.email || 'AG')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="bg-muted/25">
      <main className="mx-auto max-w-5xl space-y-5 sm:space-y-6 px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link href="/" />}>Storefront</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>My Account</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <h1 className="text-2xl font-bold tracking-tight">My Account</h1>
            <p className="text-sm text-muted-foreground">
              Manage your profile, saved delivery addresses, and signed-in devices.
            </p>
          </div>
          {user && (
            <div className="flex flex-wrap gap-2">
              <Button
                nativeButton={false}
                variant="outline"
                size="sm"
                className="gap-1.5"
                render={<Link href="/orders" />}
              >
                <HugeiconsIcon icon={PackageIcon} className="size-3.5" />
                <span>My Orders</span>
              </Button>
              <Button
                nativeButton={false}
                variant="outline"
                size="sm"
                className="gap-1.5"
                render={<Link href="/rides" />}
              >
                <HugeiconsIcon icon={Car01Icon} className="size-3.5" />
                <span>My Rides</span>
              </Button>
              <Button
                nativeButton={false}
                variant="outline"
                size="sm"
                className="gap-1.5"
                render={<Link href="/checkout" />}
              >
                <HugeiconsIcon icon={ShoppingCart01Icon} className="size-3.5" />
                <span>Cart</span>
              </Button>
            </div>
          )}
        </div>

        {message && (
          <Alert>
            <AlertDescription>{message}</AlertDescription>
            <AlertAction>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Dismiss notice"
                onClick={() => setMessage(null)}
              >
                <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
              </Button>
            </AlertAction>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
            <AlertAction>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Dismiss error"
                onClick={() => setError(null)}
              >
                <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
              </Button>
            </AlertAction>
          </Alert>
        )}

        {loading ? (
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="p-6 space-y-3">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </Card>
            <Card className="p-6 space-y-3">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-24 w-full" />
            </Card>
          </div>
        ) : !user ? (
          <Empty className="border bg-background py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={UserIcon} />
              </EmptyMedia>
              <EmptyTitle>Sign in to manage your account</EmptyTitle>
              <EmptyDescription>
                Update your profile, save delivery addresses, and review trusted devices.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row justify-center gap-3">
              <Button nativeButton={false} render={<Link href="/login" />}>
                Sign In
              </Button>
              <Button nativeButton={false} variant="outline" render={<Link href="/signup" />}>
                Create Account
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <Tabs defaultValue="profile" className="space-y-4">
            <TabsList className="h-auto w-full justify-start overflow-x-auto no-scrollbar sm:w-fit p-1">
              <TabsTrigger value="profile" className="shrink-0 text-xs px-3 py-1.5">
                Profile &amp; Add Address
              </TabsTrigger>
              <TabsTrigger value="addresses" className="shrink-0 text-xs px-3 py-1.5">
                Saved Addresses ({addresses.length})
              </TabsTrigger>
              <TabsTrigger value="security" className="shrink-0 text-xs px-3 py-1.5">
                Devices &amp; Security
              </TabsTrigger>
            </TabsList>

            <TabsContent value="profile" className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar size="lg">
                        <AvatarFallback className="bg-primary/15 text-primary font-bold">
                          {userInitials || 'AG'}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <CardTitle className="text-base">Profile Details</CardTitle>
                        <CardDescription>
                          Your name, @handle, bio, and verified mobile number.
                        </CardDescription>
                      </div>
                    </div>
                    {user?.handle && (
                      <Button
                        nativeButton={false}
                        variant="outline"
                        size="sm"
                        render={<Link href={`/@${user.handle}`} />}
                      >
                        View Public Profile
                      </Button>
                    )}
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
                      <Field data-invalid={Boolean(profileErrors.fullName)}>
                        <FieldLabel>Full Name</FieldLabel>
                        <Input
                          value={fullName}
                          aria-invalid={Boolean(profileErrors.fullName)}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            setProfileErrors((p) => ({ ...p, fullName: undefined }));
                          }}
                          placeholder="Your full name"
                        />
                        {profileErrors.fullName && (
                          <FieldError>{profileErrors.fullName}</FieldError>
                        )}
                      </Field>
                      <Field data-invalid={Boolean(profileErrors.handle)}>
                        <div className="flex items-center justify-between gap-2">
                          <FieldLabel>Public @handle</FieldLabel>
                          {handleCheck.checking && (
                            <span className="text-[11px] text-muted-foreground">Checking...</span>
                          )}
                          {!handleCheck.checking && handleCheck.available === true && (
                            <Badge
                              variant="secondary"
                              className="h-5 px-2 text-[10px] text-emerald-700"
                            >
                              Available
                            </Badge>
                          )}
                          {!handleCheck.checking && handleCheck.available === false && (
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
                            value={handle}
                            className="pl-8"
                            aria-invalid={Boolean(profileErrors.handle)}
                            onChange={(e) => {
                              setHandle(e.target.value.replace(/^@+/, '').toLowerCase());
                              setProfileErrors((p) => ({ ...p, handle: undefined }));
                            }}
                            placeholder="your-unique-handle"
                          />
                        </div>
                        {(profileErrors.handle ||
                          (handleCheck.available === false && handleCheck.reason)) && (
                          <FieldError>{profileErrors.handle || handleCheck.reason}</FieldError>
                        )}
                      </Field>
                      <Field>
                        <FieldLabel>Bio / About</FieldLabel>
                        <Textarea
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          placeholder="Tell people a little about yourself..."
                          rows={3}
                          maxLength={500}
                        />
                      </Field>
                      <div className="flex items-center justify-between rounded-xl border border-border/70 px-3 py-2.5">
                        <div>
                          <p className="text-xs font-medium">Public Profile</p>
                          <p className="text-[11px] text-muted-foreground">
                            Allow anyone with /@{handle || 'handle'} to view your profile &amp;
                            subscriptions
                          </p>
                        </div>
                        <Switch checked={isPublicProfile} onCheckedChange={setIsPublicProfile} />
                      </div>
                      <Field data-invalid={Boolean(profileErrors.email)}>
                        <FieldLabel>Email Address</FieldLabel>
                        <Input
                          type="email"
                          value={email}
                          aria-invalid={Boolean(profileErrors.email)}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setProfileErrors((p) => ({ ...p, email: undefined }));
                          }}
                        />
                        {profileErrors.email && <FieldError>{profileErrors.email}</FieldError>}
                      </Field>
                      <div className="space-y-1.5">
                        <Label>Mobile Number</Label>
                        <Input value={user.phone || 'Not linked'} disabled />
                      </div>
                      <Button type="submit" disabled={savingProfile} className="gap-2">
                        {savingProfile && <Spinner />}
                        <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                    <div>
                      <CardTitle className="text-base">Add Delivery Address</CardTitle>
                      <CardDescription>Save a new home or work delivery location.</CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={capturingGps}
                      onClick={handleCaptureGps}
                    >
                      {capturingGps ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <HugeiconsIcon icon={Navigation03Icon} className="size-3.5" />
                      )}
                      <span>{capturingGps ? 'Locating...' : 'Use GPS'}</span>
                    </Button>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddAddress} noValidate className="space-y-3">
                      <div className="flex gap-1.5">
                        {['Home', 'Work', 'Other'].map((lbl) => (
                          <Button
                            key={lbl}
                            type="button"
                            size="sm"
                            variant={label === lbl ? 'default' : 'outline'}
                            onClick={() => setLabel(lbl)}
                          >
                            {lbl}
                          </Button>
                        ))}
                      </div>
                      {!user?.phone && (
                        <Field data-invalid={Boolean(addrFieldErrors.recipientPhone)}>
                          <Input
                            value={recipientPhone}
                            aria-invalid={Boolean(addrFieldErrors.recipientPhone)}
                            onChange={(e) => {
                              setRecipientPhone(e.target.value);
                              setAddrFieldErrors((p) => ({ ...p, recipientPhone: undefined }));
                            }}
                            placeholder="Recipient Mobile Number *"
                          />
                          {addrFieldErrors.recipientPhone && (
                            <FieldError className="text-xs">
                              {addrFieldErrors.recipientPhone}
                            </FieldError>
                          )}
                        </Field>
                      )}
                      <Field data-invalid={Boolean(addrFieldErrors.addressLine1)}>
                        <Input
                          value={addressLine1}
                          aria-invalid={Boolean(addrFieldErrors.addressLine1)}
                          onChange={(e) => {
                            setAddressLine1(e.target.value);
                            setAddrFieldErrors((p) => ({ ...p, addressLine1: undefined }));
                          }}
                          placeholder="Flat, House no., Building *"
                        />
                        {addrFieldErrors.addressLine1 && (
                          <FieldError className="text-xs">
                            {addrFieldErrors.addressLine1}
                          </FieldError>
                        )}
                      </Field>
                      <Input
                        value={addressLine2}
                        onChange={(e) => setAddressLine2(e.target.value)}
                        placeholder="Area, Street, Landmark"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                        <Input
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="City"
                        />
                        <Select value={state} onValueChange={(v) => v && setState(v)}>
                          <SelectTrigger className="w-full text-xs">
                            <SelectValue placeholder="State" />
                          </SelectTrigger>
                          <SelectContent>
                            {INDIAN_STATES.map((st) => (
                              <SelectItem key={st} value={st}>
                                {st}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Field data-invalid={Boolean(addrFieldErrors.postalCode)}>
                          <Input
                            value={postalCode}
                            aria-invalid={Boolean(addrFieldErrors.postalCode)}
                            onChange={(e) => {
                              setPostalCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                              setAddrFieldErrors((p) => ({ ...p, postalCode: undefined }));
                            }}
                            placeholder="Pincode *"
                            inputMode="numeric"
                          />
                          {addrFieldErrors.postalCode && (
                            <FieldError className="text-xs">
                              {addrFieldErrors.postalCode}
                            </FieldError>
                          )}
                        </Field>
                      </div>
                      <Button type="submit" disabled={savingAddr} className="w-full gap-2">
                        {savingAddr && <Spinner />}
                        <span>{savingAddr ? 'Saving...' : 'Save Address'}</span>
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="addresses">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <HugeiconsIcon icon={Location01Icon} className="size-4 text-primary" />
                    <span>Saved Delivery Addresses ({addresses.length})</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {addresses.length === 0 ? (
                    <Empty className="border p-6">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <HugeiconsIcon icon={Location01Icon} />
                        </EmptyMedia>
                        <EmptyTitle className="text-base">No saved addresses yet</EmptyTitle>
                        <EmptyDescription>
                          Use the Profile &amp; Add Address tab to save your first delivery
                          location.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    addresses.map((addr) => {
                      const isDef = Boolean(addr.isDefault || addr.is_default);
                      return (
                        <div
                          key={addr.id}
                          className={`flex flex-col gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                            isDef ? 'border-primary bg-primary/5' : 'border-border'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 font-semibold text-sm">
                              <span>{addr.label || 'Address'}</span>
                              {isDef && (
                                <Badge variant="secondary" className="gap-1 text-[10px]">
                                  <HugeiconsIcon
                                    icon={CheckmarkCircle02Icon}
                                    className="size-3 text-primary"
                                  />
                                  Default
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {addr.addressLine1 || addr.address_line1}
                              {addr.addressLine2 || addr.address_line2
                                ? `, ${addr.addressLine2 || addr.address_line2}`
                                : ''}
                              {addr.city ? `, ${addr.city}` : ''}{' '}
                              {addr.postalCode || addr.postal_code || ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {!isDef && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  setError(null);
                                  try {
                                    await customerApi.setDefaultAddress(addr.id);
                                    await loadAccount();
                                    setMessage('Default delivery address updated.');
                                    toast.add({
                                      title: 'Default address updated',
                                      type: 'success',
                                      timeout: 2500,
                                    });
                                  } catch (err: any) {
                                    setError(err?.message || 'Unable to update default address.');
                                  }
                                }}
                              >
                                Set Default
                              </Button>
                            )}

                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => setDeleteAddrTarget(addr)}
                            >
                              Remove
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="security">
              <KnownDevicesCard
                appId="customer"
                onCurrentSessionRevoked={() => {
                  window.location.href = '/';
                }}
              />
            </TabsContent>
          </Tabs>
        )}
      </main>
      <AlertDialog
        open={Boolean(deleteAddrTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingAddr) setDeleteAddrTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove saved address?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{' '}
              <strong>{deleteAddrTarget?.label || 'this address'}</strong> (
              {deleteAddrTarget?.addressLine1 || deleteAddrTarget?.address_line1})?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingAddr}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletingAddr}
              onClick={async () => {
                if (!deleteAddrTarget) return;
                const targetId = deleteAddrTarget.id;
                setDeletingAddr(true);
                setError(null);
                try {
                  await customerApi.deleteAddress(targetId);
                  setDeleteAddrTarget(null);
                  await loadAccount();
                  setMessage('Address removed.');
                  toast.add({
                    title: 'Address removed',
                    type: 'info',
                    timeout: 2500,
                  });
                } catch (err: any) {
                  const msg = err?.message || 'Unable to remove address.';
                  setDeleteAddrTarget(null);
                  setError(msg);
                  toast.add({ title: 'Error', description: msg, type: 'error', timeout: 4000 });
                } finally {
                  setDeletingAddr(false);
                }
              }}
            >
              {deletingAddr ? 'Removing...' : 'Remove Address'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
