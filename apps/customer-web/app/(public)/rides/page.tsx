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
  AlertDialogTrigger,
  AlertTitle,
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
  HugeiconsIcon,
  Input,
  Label,
  Progress,
  RadioGroup,
  RadioGroupItem,
  ScrollArea,
  Separator,
  Skeleton,
  Spinner,
  toast,
} from '@allgo/ui';
import {
  ArrowUpDownIcon,
  Call02Icon,
  Cancel01Icon,
  Car01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Location01Icon,
  Motorbike01Icon,
  Navigation03Icon,
  RefreshIcon,
  Shield01Icon,
} from '@allgo/ui/icons';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';

const PRESET_LOCATIONS = [
  { label: 'Anna Nagar, Chennai', lat: 13.085, lng: 80.2101 },
  { label: 'T. Nagar, Chennai', lat: 13.0418, lng: 80.2341 },
  { label: 'Adyar, Chennai', lat: 13.0012, lng: 80.2565 },
  { label: 'Velachery, Chennai', lat: 12.9756, lng: 80.2207 },
  { label: 'Chennai Central', lat: 13.0827, lng: 80.2707 },
];

const RIDE_STEPS = [
  { keys: ['REQUESTED', 'SEARCHING_FOR_DRIVER'], label: 'Finding Driver' },
  { keys: ['ACCEPTED', 'DRIVER_ASSIGNED', 'DRIVER_ARRIVING'], label: 'Driver Assigned' },
  { keys: ['ARRIVED', 'DRIVER_ARRIVED'], label: 'Driver Arrived' },
  { keys: ['IN_PROGRESS', 'TRIP_STARTED'], label: 'On Trip' },
  { keys: ['COMPLETED'], label: 'Completed' },
];

function formatRideStatus(status?: string): string {
  switch (String(status || 'REQUESTED').toUpperCase()) {
    case 'REQUESTED':
    case 'SEARCHING_FOR_DRIVER':
      return 'Finding Driver';
    case 'ACCEPTED':
    case 'DRIVER_ASSIGNED':
      return 'Driver Assigned';
    case 'DRIVER_ARRIVING':
      return 'Driver Arriving';
    case 'ARRIVED':
    case 'DRIVER_ARRIVED':
      return 'Driver Arrived';
    case 'IN_PROGRESS':
    case 'TRIP_STARTED':
      return 'On Trip';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return String(status || 'Requested')
        .replaceAll('_', ' ')
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function formatVehicleLabel(cat: string): string {
  switch (String(cat || '').toUpperCase()) {
    case 'BIKE':
      return 'AllGo Bike';
    case 'AUTO':
      return 'AllGo Auto';
    case 'CAB_ECONOMY':
      return 'Mini Cab';
    case 'CAB_PREMIUM':
      return 'Prime Sedan';
    default:
      return String(cat || 'Ride').replaceAll('_', ' ');
  }
}

const RAPIDO_VEHICLES = [
  { key: 'BIKE', label: 'Bike Taxi', subtitle: 'Fastest solo commute', icon: Motorbike01Icon },
  { key: 'AUTO', label: 'AllGo Auto', subtitle: 'Doorstep quick pick', icon: Car01Icon },
  { key: 'CAB_ECONOMY', label: 'Mini Cab', subtitle: 'AC hatchbacks', icon: Car01Icon },
  { key: 'CAB_PREMIUM', label: 'Prime Sedan', subtitle: 'Extra comfort', icon: Car01Icon },
] as const;

function CustomerRidesContent() {
  const searchParams = useSearchParams();
  const vehicleParam = searchParams.get('vehicle');
  const [user, setUser] = useState<any>(null);
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [pastRides, setPastRides] = useState<any[]>([]);

  const [pickupAddress, setPickupAddress] = useState('Anna Nagar, Chennai');
  const [dropoffAddress, setDropoffAddress] = useState('T. Nagar, Chennai');
  const [pickupLat, setPickupLat] = useState(13.085);
  const [pickupLng, setPickupLng] = useState(80.2101);
  const [dropoffLat, setDropoffLat] = useState(13.0418);
  const [dropoffLng, setDropoffLng] = useState(80.2341);
  const [pickupCoordsLabel, setPickupCoordsLabel] = useState('Anna Nagar, Chennai');
  const [dropoffCoordsLabel, setDropoffCoordsLabel] = useState('T. Nagar, Chennai');
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [pickupSuggestions, setPickupSuggestions] = useState<any[]>([]);
  const [dropoffSuggestions, setDropoffSuggestions] = useState<any[]>([]);

  const [estimates, setEstimates] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('AUTO');
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE' | 'WALLET' | 'CASH'>('ONLINE');
  const [specialNote, setSpecialNote] = useState('');
  const [activeRide, setActiveRide] = useState<any>(null);

  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [cancelRideOpen, setCancelRideOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tripFieldErrors, setTripFieldErrors] = useState<
    Partial<Record<'pickup' | 'dropoff', string>>
  >({});

  const loadRidesContext = useCallback(async () => {
    setInitialLoading(true);
    try {
      const me = await customerApi.getMe().catch(() => null);
      setUser(me);
      if (!me?.id) {
        setPastRides([]);
        setSavedAddresses([]);
        return;
      }

      const [ridesList, addrs] = await Promise.all([
        customerApi.listRides().catch(() => []),
        customerApi.listAddresses().catch(() => []),
      ]);
      const ridesArr = Array.isArray(ridesList) ? ridesList : [];
      setPastRides(ridesArr);
      setSavedAddresses(Array.isArray(addrs) ? addrs : []);

      const ongoing = ridesArr.find(
        (r: any) => r.status && r.status !== 'COMPLETED' && r.status !== 'CANCELLED',
      );
      if (ongoing?.id) {
        const detailed = await customerApi.getRide(ongoing.id).catch(() => ongoing);
        setActiveRide(detailed);
      }
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    if (
      vehicleParam &&
      ['BIKE', 'AUTO', 'CAB_ECONOMY', 'CAB_PREMIUM'].includes(vehicleParam.toUpperCase())
    ) {
      setSelectedCategory(vehicleParam.toUpperCase());
    }
  }, [vehicleParam]);

  useEffect(() => {
    void loadRidesContext();
  }, [loadRidesContext]);

  useEffect(() => {
    if (!activeRide?.id || activeRide.status === 'COMPLETED' || activeRide.status === 'CANCELLED') {
      return;
    }
    const timer = setInterval(() => {
      customerApi
        .getRide(activeRide.id)
        .then((fresh) => setActiveRide(fresh))
        .catch(() => {});
    }, 8000);
    return () => clearInterval(timer);
  }, [activeRide?.id, activeRide?.status]);

  const handlePlaceSearch = (query: string, target: 'pickup' | 'dropoff') => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!user || query.trim().length < 3) {
      if (target === 'pickup') setPickupSuggestions([]);
      else setDropoffSuggestions([]);
      return;
    }
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await customerApi.searchPlaces(query.trim(), pickupLat, pickupLng);
        const list = Array.isArray(res) ? res : [];
        if (target === 'pickup') setPickupSuggestions(list.slice(0, 4));
        else setDropoffSuggestions(list.slice(0, 4));
      } catch {
        if (target === 'pickup') setPickupSuggestions([]);
        else setDropoffSuggestions([]);
      }
    }, 240);
  };

  const extractGeocodeCoords = (geo: any): { latitude: number; longitude: number } | null => {
    const first = Array.isArray(geo) ? geo[0] : geo;
    const lat = first?.location?.latitude ?? first?.latitude;
    const lng = first?.location?.longitude ?? first?.longitude;
    if (typeof lat === 'number' && typeof lng === 'number') {
      return { latitude: lat, longitude: lng };
    }
    return null;
  };

  const applyPlaceSelection = async (place: any, target: 'pickup' | 'dropoff') => {
    const label = place.description || place.formattedAddress || place.mainText || '';
    if (target === 'pickup') {
      setPickupAddress(label);
      setPickupCoordsLabel(label);
      setPickupSuggestions([]);
    } else {
      setDropoffAddress(label);
      setDropoffCoordsLabel(label);
      setDropoffSuggestions([]);
    }
    if (place.lat && place.lng) {
      if (target === 'pickup') {
        setPickupLat(place.lat);
        setPickupLng(place.lng);
      } else {
        setDropoffLat(place.lat);
        setDropoffLng(place.lng);
      }
      return;
    }
    try {
      const geo = await customerApi.geocodeAddress(label);
      const coords = extractGeocodeCoords(geo);
      if (coords) {
        if (target === 'pickup') {
          setPickupLat(coords.latitude);
          setPickupLng(coords.longitude);
        } else {
          setDropoffLat(coords.latitude);
          setDropoffLng(coords.longitude);
        }
      }
    } catch {}
  };

  const resolveTripCoordinates = async () => {
    let pLat = pickupLat;
    let pLng = pickupLng;
    let dLat = dropoffLat;
    let dLng = dropoffLng;

    const cleanPickup = pickupAddress.trim();
    const cleanDropoff = dropoffAddress.trim();

    if (cleanPickup && cleanPickup !== pickupCoordsLabel) {
      try {
        const geo = await customerApi.geocodeAddress(cleanPickup);
        const coords = extractGeocodeCoords(geo);
        if (coords) {
          pLat = coords.latitude;
          pLng = coords.longitude;
          setPickupLat(pLat);
          setPickupLng(pLng);
          setPickupCoordsLabel(cleanPickup);
        }
      } catch {}
    }

    if (cleanDropoff && cleanDropoff !== dropoffCoordsLabel) {
      try {
        const geo = await customerApi.geocodeAddress(cleanDropoff);
        const coords = extractGeocodeCoords(geo);
        if (coords) {
          dLat = coords.latitude;
          dLng = coords.longitude;
          setDropoffLat(dLat);
          setDropoffLng(dLng);
          setDropoffCoordsLabel(cleanDropoff);
        }
      } catch {}
    }

    return {
      pickupLocation: { latitude: pLat, longitude: pLng },
      dropoffLocation: { latitude: dLat, longitude: dLng },
    };
  };

  const handleUseGpsPickup = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('GPS is not supported by your browser.');
      return;
    }
    setGpsBusy(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setPickupLat(lat);
          setPickupLng(lng);
          if (user) {
            const rev = await customerApi.reverseGeocode(lat, lng).catch(() => null);
            const addrText =
              rev?.formattedAddress || `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
            setPickupAddress(addrText);
            setPickupCoordsLabel(addrText);
          } else {
            const addrText = `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
            setPickupAddress(addrText);
            setPickupCoordsLabel(addrText);
          }
          toast.add({
            title: 'Pickup updated',
            description: 'Using your current GPS location.',
            type: 'success',
            timeout: 2500,
          });
        } finally {
          setGpsBusy(false);
        }
      },
      () => {
        setGpsBusy(false);
        setError('Unable to access your GPS location. Please enter a pickup address manually.');
      },
    );
  };

  const handleSwapLocations = () => {
    setPickupAddress(dropoffAddress);
    setDropoffAddress(pickupAddress);
    setPickupCoordsLabel(dropoffCoordsLabel);
    setDropoffCoordsLabel(pickupCoordsLabel);
    setPickupLat(dropoffLat);
    setPickupLng(dropoffLng);
    setDropoffLat(pickupLat);
    setDropoffLng(pickupLng);
    setEstimates([]);
  };

  const handleEstimate = async () => {
    if (!user) {
      setError('Please sign in to compare live ride fares and book a ride.');
      return;
    }
    const nextErrors: Partial<Record<'pickup' | 'dropoff', string>> = {};
    if (!pickupAddress.trim()) nextErrors.pickup = 'Please enter a pickup location.';
    if (!dropoffAddress.trim()) nextErrors.dropoff = 'Please enter a dropoff destination.';
    if (Object.keys(nextErrors).length > 0) {
      setTripFieldErrors(nextErrors);
      return;
    }
    setTripFieldErrors({});
    setLoading(true);
    setError(null);
    try {
      const coords = await resolveTripCoordinates();
      const res = await customerApi.estimateRideFare(coords);
      const list = Array.isArray(res) ? res : [];
      setEstimates(list);
      if (list.length > 0 && !list.some((e) => e.vehicleCategory === selectedCategory)) {
        setSelectedCategory(list[0].vehicleCategory);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to calculate ride fares right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleBook = async () => {
    if (!user) {
      setError('Please sign in to book an AllGo Ride.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const coords = await resolveTripCoordinates();
      const ride = await customerApi.bookRide({
        vehicleCategory: selectedCategory,
        pickupLocation: coords.pickupLocation,
        pickupAddress: pickupAddress.trim(),
        dropoffLocation: coords.dropoffLocation,
        dropoffAddress: dropoffAddress.trim(),
        paymentMethod,
        specialInstructions: specialNote.trim() || undefined,
      });
      const detailed = ride?.id ? await customerApi.getRide(ride.id).catch(() => ride) : ride;
      setActiveRide(detailed);
      setEstimates([]);
      toast.add({
        title: 'Ride requested!',
        description: 'Searching for nearby AllGo drivers.',
        type: 'success',
        timeout: 3500,
      });
      void customerApi
        .listRides()
        .then((r) => setPastRides(Array.isArray(r) ? r : []))
        .catch(() => {});
    } catch (err: any) {
      setError(err?.message || 'Unable to book ride. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const rideStatus = String(activeRide?.status || '').toUpperCase();
  const activeStepIdx = RIDE_STEPS.findIndex((s) => s.keys.includes(rideStatus));
  const rideProgressPct =
    activeStepIdx >= 0 ? Math.round(((activeStepIdx + 1) / RIDE_STEPS.length) * 100) : 20;

  return (
    <div className="bg-muted/25">
      <main className="mx-auto max-w-6xl space-y-5 sm:space-y-6 px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-card p-4 sm:p-5 shadow-2xs">
          <div className="space-y-1.5">
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link href="/" />}>Food &amp; Mart</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>AllGo Rides</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <div className="flex items-center gap-2">
              <Badge className="bg-amber-500 text-slate-950 hover:bg-amber-500">AllGo Rides</Badge>
              <Badge variant="outline">Bike • Auto • Cab</Badge>
            </div>
            <h1 className="text-xl font-bold tracking-tight sm:text-3xl">
              Quick Pickup &amp; Upfront City Rides
            </h1>
            <p className="text-sm text-muted-foreground">
              Pick a ride mode, set pickup &amp; destination, compare live fares, and ride with PIN
              safety.
            </p>
          </div>
          {!user && !initialLoading && (
            <Button
              nativeButton={false}
              size="sm"
              className="bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold"
              render={<Link href="/login?redirect=/rides" />}
            >
              Sign In to Book Ride
            </Button>
          )}
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Ride booking notice</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-2">
              <span>{error}</span>
              {!user && (
                <Button
                  nativeButton={false}
                  size="xs"
                  variant="outline"
                  render={<Link href="/login" />}
                >
                  Sign In
                </Button>
              )}
            </AlertDescription>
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

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Left Column: Booking / Active Ride */}
          <div className="space-y-5 lg:col-span-3">
            {initialLoading ? (
              <Card className="p-6 space-y-4">
                <Skeleton className="h-6 w-1/3" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-10 w-full" />
              </Card>
            ) : activeRide ? (
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg">
                        Ride #
                        {activeRide.rideNumber ||
                          activeRide.ride_number ||
                          activeRide.id?.slice(0, 8)}
                      </CardTitle>
                      <CardDescription>
                        {formatVehicleLabel(activeRide.vehicleCategory || activeRide.ride_type)} •{' '}
                        {activeRide.pickupAddress || activeRide.pickup_address} →{' '}
                        {activeRide.dropoffAddress || activeRide.drop_address}
                      </CardDescription>
                    </div>
                    <Badge
                      variant={
                        rideStatus === 'CANCELLED'
                          ? 'destructive'
                          : rideStatus === 'COMPLETED'
                            ? 'default'
                            : 'secondary'
                      }
                    >
                      {formatRideStatus(rideStatus)}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5 text-sm">
                  {rideStatus !== 'CANCELLED' && (
                    <div className="space-y-3">
                      <Progress value={rideProgressPct} className="w-full" />
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                        {RIDE_STEPS.map((step, idx) => {
                          const reached = activeStepIdx >= idx;
                          return (
                            <div
                              key={step.label}
                              className={`rounded-lg border p-2 text-center text-[11px] font-medium ${
                                reached
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-border text-muted-foreground'
                              }`}
                            >
                              {step.label}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(activeRide.startOtp || activeRide.start_otp) &&
                    rideStatus !== 'COMPLETED' &&
                    rideStatus !== 'CANCELLED' && (
                      <Alert className="border-amber-500/40 bg-amber-500/10">
                        <HugeiconsIcon icon={Shield01Icon} className="size-5 text-amber-700" />
                        <AlertTitle className="font-bold text-amber-900 dark:text-amber-200">
                          Start Ride PIN: {activeRide.startOtp || activeRide.start_otp}
                        </AlertTitle>
                        <AlertDescription className="text-xs text-amber-800/80 dark:text-amber-300/80">
                          Share this PIN with your driver to begin your trip.
                        </AlertDescription>
                      </Alert>
                    )}

                  {activeRide.driver ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5">
                      <div>
                        <div className="text-xs text-muted-foreground">Your Driver</div>
                        <div className="font-semibold">{activeRide.driver.name}</div>
                        {activeRide.driver.vehicle && (
                          <div className="text-xs text-muted-foreground">
                            {activeRide.driver.vehicle}
                          </div>
                        )}
                      </div>
                      {activeRide.driver.phone && (
                        <Button
                          nativeButton={false}
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          render={<a href={`tel:${activeRide.driver.phone}`} />}
                        >
                          <HugeiconsIcon icon={Call02Icon} className="size-3.5" />
                          <span>Call Driver</span>
                        </Button>
                      )}
                    </div>
                  ) : (
                    rideStatus === 'REQUESTED' && (
                      <div className="flex items-center gap-2 rounded-xl border border-dashed p-3.5 text-xs text-muted-foreground">
                        <Spinner className="size-3.5" />
                        <span>Broadcasting your request to nearby drivers...</span>
                      </div>
                    )
                  )}

                  <div className="flex items-center justify-between rounded-xl bg-muted/40 px-4 py-3">
                    <span className="text-muted-foreground">Estimated Fare</span>
                    <span className="text-lg font-bold">
                      ₹
                      {Number(activeRide.totalFareInr || activeRide.total_fare_inr || 0).toFixed(0)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={async () => {
                        try {
                          const fresh = await customerApi.getRide(activeRide.id);
                          setActiveRide(fresh);
                        } catch (err: any) {
                          setError(err?.message || 'Unable to refresh ride status.');
                        }
                      }}
                    >
                      <HugeiconsIcon icon={RefreshIcon} className="size-3.5" />
                      <span>Refresh Status</span>
                    </Button>
                    {rideStatus !== 'COMPLETED' && rideStatus !== 'CANCELLED' ? (
                      <AlertDialog open={cancelRideOpen} onOpenChange={setCancelRideOpen}>
                        <AlertDialogTrigger
                          render={<Button variant="destructive" size="sm" disabled={loading} />}
                        >
                          {loading ? 'Cancelling...' : 'Cancel Ride'}
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Cancel this ride?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Your driver search or pickup will be cancelled immediately.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Keep Ride</AlertDialogCancel>
                            <AlertDialogAction
                              variant="destructive"
                              disabled={loading}
                              onClick={async () => {
                                setLoading(true);
                                setError(null);
                                try {
                                  await customerApi.cancelRide(
                                    activeRide.id,
                                    'Cancelled by customer',
                                  );
                                  setCancelRideOpen(false);
                                  setActiveRide(null);
                                  toast.add({
                                    title: 'Ride cancelled',
                                    type: 'info',
                                    timeout: 3000,
                                  });
                                  void loadRidesContext();
                                } catch (err: any) {
                                  const msg = err?.message || 'Unable to cancel this ride.';
                                  setCancelRideOpen(false);
                                  setError(msg);
                                  toast.add({
                                    title: 'Cancellation failed',
                                    description: msg,
                                    type: 'error',
                                    timeout: 4000,
                                  });
                                } finally {
                                  setLoading(false);
                                }
                              }}
                            >
                              {loading ? 'Cancelling...' : 'Confirm Cancel'}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    ) : (
                      <Button size="sm" onClick={() => setActiveRide(null)}>
                        Book Another Ride
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Plan Your Trip</CardTitle>
                  <CardDescription>
                    Choose your ride type and enter pickup &amp; destination for instant fares.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Rapido-style Quick Vehicle Mode Selector */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {RAPIDO_VEHICLES.map((v) => {
                      const active = selectedCategory === v.key;
                      return (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => setSelectedCategory(v.key)}
                          className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-all ${
                            active
                              ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500'
                              : 'border-border hover:bg-muted/40'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between">
                            <HugeiconsIcon
                              icon={v.icon}
                              className={`size-4 ${active ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}`}
                            />
                            {active && <span className="size-2 rounded-full bg-amber-500" />}
                          </div>
                          <span className="text-xs font-bold leading-tight">{v.label}</span>
                          <span className="text-[10px] text-muted-foreground leading-tight">
                            {v.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Pickup */}
                  <Field
                    data-invalid={Boolean(tripFieldErrors.pickup)}
                    className="relative space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <Label className="inline-flex items-center gap-1.5 text-xs font-medium">
                        <span className="size-2 rounded-full bg-emerald-500" />
                        <span>Pickup Location</span>
                      </Label>
                      <button
                        type="button"
                        disabled={gpsBusy}
                        onClick={handleUseGpsPickup}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"
                      >
                        {gpsBusy ? (
                          <Spinner className="size-3" />
                        ) : (
                          <HugeiconsIcon icon={Navigation03Icon} className="size-3" />
                        )}
                        <span>{gpsBusy ? 'Locating...' : 'Use Current GPS'}</span>
                      </button>
                    </div>
                    <Input
                      value={pickupAddress}
                      aria-invalid={Boolean(tripFieldErrors.pickup)}
                      onChange={(e) => {
                        setPickupAddress(e.target.value);
                        setTripFieldErrors((p) => ({ ...p, pickup: undefined }));
                        void handlePlaceSearch(e.target.value, 'pickup');
                      }}
                      placeholder="Enter pickup location"
                    />
                    {tripFieldErrors.pickup && (
                      <FieldError className="text-xs">{tripFieldErrors.pickup}</FieldError>
                    )}
                    {pickupSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border bg-popover p-1 shadow-md">
                        {pickupSuggestions.map((p: any, idx: number) => (
                          <button
                            key={p.placeId || idx}
                            type="button"
                            onClick={() => void applyPlaceSelection(p, 'pickup')}
                            className="block w-full rounded-md px-3 py-2 text-left text-xs hover:bg-muted"
                          >
                            {p.description || p.formattedAddress}
                          </button>
                        ))}
                      </div>
                    )}
                  </Field>

                  {/* Quick Saved Address / Swap */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {savedAddresses.slice(0, 2).map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            const text =
                              `${addr.addressLine1 || addr.address_line1}, ${addr.city || ''}`.trim();
                            setPickupAddress(text);
                            setPickupCoordsLabel(text);
                            if (addr.latitude && addr.longitude) {
                              setPickupLat(Number(addr.latitude));
                              setPickupLng(Number(addr.longitude));
                            }
                          }}
                          className="rounded-full border px-2.5 py-0.5 text-[11px] hover:bg-muted"
                        >
                          Pickup: {addr.label || 'Saved'}
                        </button>
                      ))}
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      className="gap-1 text-xs"
                      onClick={handleSwapLocations}
                    >
                      <HugeiconsIcon icon={ArrowUpDownIcon} className="size-3.5" />
                      <span>Swap</span>
                    </Button>
                  </div>

                  {/* Dropoff */}
                  <Field
                    data-invalid={Boolean(tripFieldErrors.dropoff)}
                    className="relative space-y-1.5"
                  >
                    <Label className="inline-flex items-center gap-1.5 text-xs font-medium">
                      <span className="size-2 rounded-full bg-rose-500" />
                      <span>Dropoff Destination</span>
                    </Label>
                    <Input
                      value={dropoffAddress}
                      aria-invalid={Boolean(tripFieldErrors.dropoff)}
                      onChange={(e) => {
                        setDropoffAddress(e.target.value);
                        setTripFieldErrors((p) => ({ ...p, dropoff: undefined }));
                        void handlePlaceSearch(e.target.value, 'dropoff');
                      }}
                      placeholder="Where are you going?"
                    />
                    {tripFieldErrors.dropoff && (
                      <FieldError className="text-xs">{tripFieldErrors.dropoff}</FieldError>
                    )}
                    {dropoffSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border bg-popover p-1 shadow-md">
                        {dropoffSuggestions.map((p: any, idx: number) => (
                          <button
                            key={p.placeId || idx}
                            type="button"
                            onClick={() => void applyPlaceSelection(p, 'dropoff')}
                            className="block w-full rounded-md px-3 py-2 text-left text-xs hover:bg-muted"
                          >
                            {p.description || p.formattedAddress}
                          </button>
                        ))}
                      </div>
                    )}
                  </Field>

                  {/* Quick Destination Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {savedAddresses.slice(0, 2).map((addr) => (
                      <button
                        key={`drop-${addr.id}`}
                        type="button"
                        onClick={() => {
                          const text =
                            `${addr.addressLine1 || addr.address_line1}, ${addr.city || ''}`.trim();
                          setDropoffAddress(text);
                          setDropoffCoordsLabel(text);
                          if (addr.latitude && addr.longitude) {
                            setDropoffLat(Number(addr.latitude));
                            setDropoffLng(Number(addr.longitude));
                          }
                        }}
                        className="rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/10"
                      >
                        Drop: {addr.label || 'Saved'}
                      </button>
                    ))}
                    {PRESET_LOCATIONS.map((loc) => (
                      <button
                        key={loc.label}
                        type="button"
                        onClick={() => {
                          setDropoffAddress(loc.label);
                          setDropoffCoordsLabel(loc.label);
                          setDropoffLat(loc.lat);
                          setDropoffLng(loc.lng);
                        }}
                        className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] hover:bg-muted"
                      >
                        {loc.label}
                      </button>
                    ))}
                  </div>

                  <Button
                    variant={estimates.length > 0 ? 'outline' : 'default'}
                    className="w-full gap-2"
                    onClick={handleEstimate}
                    disabled={loading}
                  >
                    {loading && <Spinner />}
                    <span>{loading ? 'Calculating Fares...' : 'Compare Ride Fares'}</span>
                  </Button>

                  {estimates.length > 0 && (
                    <div className="space-y-3 pt-2">
                      <Separator />
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Choose Ride Option
                      </Label>
                      <RadioGroup
                        value={selectedCategory}
                        onValueChange={(val) => val && setSelectedCategory(val)}
                        className="gap-2"
                      >
                        {estimates.map((est) => {
                          const cat = est.vehicleCategory;
                          const active = selectedCategory === cat;
                          const isBike = cat === 'BIKE';
                          return (
                            <label
                              key={cat}
                              className={`flex w-full cursor-pointer items-center justify-between rounded-xl border p-3.5 text-left transition-all ${
                                active
                                  ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                  : 'border-border hover:bg-muted/40'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <RadioGroupItem value={cat} />
                                <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-primary">
                                  <HugeiconsIcon
                                    icon={isBike ? Motorbike01Icon : Car01Icon}
                                    className="size-5"
                                  />
                                </div>
                                <div>
                                  <div className="font-semibold text-sm flex items-center gap-1.5">
                                    <span>{formatVehicleLabel(cat)}</span>
                                    {active && (
                                      <HugeiconsIcon
                                        icon={CheckmarkCircle02Icon}
                                        className="size-3.5 text-primary"
                                      />
                                    )}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    ~{est.estimatedDurationMinutes} mins •{' '}
                                    {Number(est.estimatedDistanceKm).toFixed(1)} km
                                  </div>
                                </div>
                              </div>
                              <div className="text-right">
                                <span className="font-bold text-base">
                                  ₹{Number(est.totalFareInr).toFixed(0)}
                                </span>
                                <div className="text-[10px] text-muted-foreground">Incl. taxes</div>
                              </div>
                            </label>
                          );
                        })}
                      </RadioGroup>

                      <RadioGroup
                        value={paymentMethod}
                        onValueChange={(val) =>
                          setPaymentMethod((val as 'ONLINE' | 'WALLET' | 'CASH') || 'ONLINE')
                        }
                        className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2"
                      >
                        {(['ONLINE', 'WALLET', 'CASH'] as const).map((pm) => (
                          <label
                            key={pm}
                            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-2 sm:px-3 text-[11px] sm:text-xs font-medium transition-colors ${
                              paymentMethod === pm
                                ? 'border-primary bg-primary/5 text-primary'
                                : 'border-border hover:bg-muted/40'
                            }`}
                          >
                            <RadioGroupItem value={pm} />
                            <span>
                              {pm === 'ONLINE' ? 'UPI / Card' : pm === 'WALLET' ? 'Wallet' : 'Cash'}
                            </span>
                          </label>
                        ))}
                      </RadioGroup>

                      <Input
                        value={specialNote}
                        onChange={(e) => setSpecialNote(e.target.value)}
                        placeholder="Pickup note for driver (optional)"
                      />

                      <Button
                        className="w-full gap-2"
                        size="lg"
                        onClick={handleBook}
                        disabled={loading}
                      >
                        {loading && <Spinner />}
                        <span>Book {formatVehicleLabel(selectedCategory)}</span>
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column: Recent Rides History */}
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Rides</CardTitle>
                <CardDescription>Your past and ongoing trips on AllGo.</CardDescription>
              </CardHeader>
              <CardContent>
                {!user ? (
                  <Empty className="border p-6">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <HugeiconsIcon icon={Car01Icon} />
                      </EmptyMedia>
                      <EmptyTitle className="text-base">Sign in for ride history</EmptyTitle>
                      <EmptyDescription>
                        Sign in to view your ride history and active bookings.
                      </EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button
                        nativeButton={false}
                        size="sm"
                        render={<Link href="/login?redirect=/rides" />}
                      >
                        Sign In
                      </Button>
                    </EmptyContent>
                  </Empty>
                ) : pastRides.length === 0 ? (
                  <Empty className="border p-6">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <HugeiconsIcon icon={Car01Icon} />
                      </EmptyMedia>
                      <EmptyTitle className="text-base">No rides yet</EmptyTitle>
                      <EmptyDescription>
                        Compare fares to book your first trip on AllGo!
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <ScrollArea className="max-h-[460px] pr-2">
                    <div className="space-y-2.5">
                      {pastRides.slice(0, 10).map((r: any) => {
                        const rNo = r.ride_number || r.rideNumber || r.id?.slice(0, 8);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={async () => {
                              const detail = await customerApi.getRide(r.id).catch(() => r);
                              setActiveRide(detail);
                            }}
                            className="flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left text-xs hover:bg-muted/40 transition-colors"
                          >
                            <div className="flex-1 space-y-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold">#{rNo}</span>
                                <Badge variant="outline" className="text-[10px]">
                                  {formatRideStatus(r.status)}
                                </Badge>
                              </div>
                              <p className="truncate text-muted-foreground">
                                <HugeiconsIcon
                                  icon={Location01Icon}
                                  className="inline size-3 mr-1 text-primary"
                                />
                                {r.pickup_address || r.pickupAddress} →{' '}
                                {r.drop_address || r.dropoffAddress}
                              </p>
                              {r.created_at && (
                                <p className="text-[10px] text-muted-foreground">
                                  <HugeiconsIcon
                                    icon={Clock01Icon}
                                    className="inline size-3 mr-1"
                                  />
                                  {new Date(r.created_at).toLocaleDateString()}
                                </p>
                              )}
                            </div>
                            <span className="shrink-0 font-bold text-sm">
                              ₹{Number(r.total_fare_inr || r.totalFareInr || 0).toFixed(0)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function CustomerRidesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <div className="grid gap-6 lg:grid-cols-5">
            <Skeleton className="h-96 rounded-2xl lg:col-span-3" />
            <Skeleton className="h-96 rounded-2xl lg:col-span-2" />
          </div>
        </div>
      }
    >
      <CustomerRidesContent />
    </Suspense>
  );
}
