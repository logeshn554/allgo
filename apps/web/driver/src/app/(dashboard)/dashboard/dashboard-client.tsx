'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Form, Link } from '@heroui/react';
import {
  AppButton,
  AppCheckbox,
  AppInput,
  AppSelect,
  AppShell,
  AuthCard,
  AuthFooter,
  AuthHeader,
  AuthLayout,
  DeviceSessionsPanel,
  MapPreview,
  PhoneNumberForm,
  appToast,
  detectCurrentLocation,
  renderNextLink,
  resolveCoordinatesFromAddress,
  type SessionRow,
} from '@org/ui-web';
import type { AuthenticatedIdentity } from '@org/types';
import { formatCurrency, formatDistanceKm } from '@org/utils';
import { driverApi, driverAuthClient } from '../../../lib/auth';
import { DriverPayoutsPanel } from './driver-payouts-panel';
import { DriverStopsChecklist } from './driver-stops-panel';

interface DeliveryJobRow {
  id: string;
  orderId: string;
  status: string;
  estimatedDistanceKm: number;
  payoutAmount: string;
  currency: string;
  pickupLatitude?: number | string | null;
  pickupLongitude?: number | string | null;
  dropoffLatitude?: number | string | null;
  dropoffLongitude?: number | string | null;
  pickupAddress?: string | null;
  dropoffAddress?: string | null;
}

interface RideRequestRow {
  id: string;
  pickupAddress: string;
  dropoffAddress: string;
  estimatedDistanceKm: number;
  estimatedFare: string;
  currency: string;
}

interface ActivePartnerTrip {
  id: string;
  rideRequestId: string;
  status: string;
  pickupAddress: string;
  dropoffAddress: string;
  estimatedFare: string;
  currency: string;
}

interface EarningRow {
  id: string;
  sourceType: string;
  netAmount: string;
  currency: string;
  createdAt: string;
}

const NAV_ITEMS = [
  { id: 'jobs', label: 'Deliveries' },
  { id: 'rides', label: 'Passenger Rides' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'devices', label: 'Devices' },
];

export default function MobilityPartnerPage() {
  const router = useRouter();
  const [identity, setIdentity] = useState<AuthenticatedIdentity | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState('jobs');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Onboarding
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('');
  const [serviceLocation, setServiceLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [enableDelivery, setEnableDelivery] = useState(true);
  const [enableRide, setEnableRide] = useState(true);
  const [vehicleType, setVehicleType] = useState('motorcycle');
  const [vehicleMake, setVehicleMake] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');

  // Partner data
  const [activeDeliveries, setActiveDeliveries] = useState<DeliveryJobRow[]>([]);
  const [deliveryJobs, setDeliveryJobs] = useState<DeliveryJobRow[]>([]);
  const [activeTrip, setActiveTrip] = useState<ActivePartnerTrip | null>(null);
  const [startPin, setStartPin] = useState('');
  const [rideRequests, setRideRequests] = useState<RideRequestRow[]>([]);
  const [earnings, setEarnings] = useState<EarningRow[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  const loadData = useCallback(async () => {
    try {
      const me = await driverApi.getMe();
      setIdentity(me);
      if (me.mobilityPartner) {
        const [activeDelRes, jobsRes, rideStateRes, ridesRes, earnRes, sessRes] =
          await Promise.allSettled([
            driverApi.get<DeliveryJobRow[]>('/partners/deliveries/active'),
            driverApi.get<DeliveryJobRow[]>('/partners/deliveries/available'),
            driverApi.get<{ activeTrip: ActivePartnerTrip | null }>('/rides/partner/active'),
            driverApi.get<RideRequestRow[]>('/rides/available'),
            driverApi.get<EarningRow[]>('/partners/earnings'),
            driverApi.get<SessionRow[]>('/devices/sessions'),
          ]);
        if (activeDelRes.status === 'fulfilled') setActiveDeliveries(activeDelRes.value);
        if (jobsRes.status === 'fulfilled') setDeliveryJobs(jobsRes.value);
        if (rideStateRes.status === 'fulfilled') setActiveTrip(rideStateRes.value?.activeTrip ?? null);
        if (ridesRes.status === 'fulfilled') setRideRequests(ridesRes.value);
        if (earnRes.status === 'fulfilled') setEarnings(earnRes.value);
        if (sessRes.status === 'fulfilled') setSessions(sessRes.value);
      }
    } catch {
      setIdentity(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleDetectServiceLocation() {
    setLocating(true);
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        appToast.danger('Location unavailable', 'Enter your operating city manually.');
        return;
      }
      setServiceLocation({ latitude: detected.latitude, longitude: detected.longitude });
      if (detected.city) setCity(detected.city);
      appToast.success('Location detected', detected.city || detected.displayName);
    } finally {
      setLocating(false);
    }
  }

  async function handleOnboard(e: FormEvent) {
    e.preventDefault();
    const capabilities: string[] = [];
    if (enableDelivery) capabilities.push('delivery');
    if (enableRide) capabilities.push('ride');
    if (capabilities.length === 0) capabilities.push('delivery');

    try {
      let resolved = serviceLocation;
      if (!resolved) {
        const geocoded = await resolveCoordinatesFromAddress({ city });
        if (!geocoded) {
          appToast.danger('Location required', 'Could not resolve your operating city. Use Current GPS or verify the city name.');
          return;
        }
        resolved = { latitude: geocoded.latitude, longitude: geocoded.longitude };
        setServiceLocation(resolved);
      }
      await driverApi.post('/partners/onboard', {
        fullName,
        city: city.trim(),
        serviceLatitude: resolved.latitude,
        serviceLongitude: resolved.longitude,
        capabilities,
        vehicle: {
          vehicleType,
          make: vehicleMake,
          model: vehicleModel,
          registrationNumber,
        },
      });
      setStatusMessage('Partner profile submitted for admin approval!');
      await loadData();
    } catch (err) {
      appToast.danger('Onboarding failed', err instanceof Error ? err.message : 'Unable to submit');
    }
  }

  async function handleToggleOnline() {
    if (!identity?.mobilityPartner) return;
    try {
      await driverApi.patch('/partners/availability', {
        isOnline: !identity.mobilityPartner.isOnline,
      });
      await loadData();
    } catch (err) {
      appToast.danger(
        'Availability update failed',
        err instanceof Error ? err.message : 'Unable to update duty status',
      );
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted">
        Loading Mobility Partner...
      </div>
    );
  }

  if (!identity) {
    return (
      <AuthLayout
        brandName="AllGo Mobility Partner"
        brandBadge="Delivery & Rides"
        asideTitle="Deliver orders & drive passengers on your schedule."
        asideDescription="Sign in with your partner phone number via OTP."
      >
        <AuthCard>
          <AuthHeader
            badge="Partner Phone OTP"
            title="Partner Sign In"
            subtitle="Enter your partner phone number to receive a 6-digit verification code."
          />
          <Card.Content>
            <PhoneNumberForm
              onSubmit={async (phoneNumber) => {
                const res = await driverAuthClient.phoneNumber.sendOtp({ phoneNumber });
                if (res.error) throw new Error(res.error.message || 'Failed to send OTP');
                appToast.info('Code sent', `Check ${phoneNumber} for your OTP.`);
                router.push(
                  `/verify-otp?${new URLSearchParams({ phone: phoneNumber, next: '/' }).toString()}`,
                );
              }}
            />
          </Card.Content>
          <AuthFooter>
            <span>
              New partner?{' '}
              <Link
                href="/signup"
                render={renderNextLink('/signup')}
                className="text-xs font-medium"
              >
                Apply as a Mobility Partner
              </Link>
            </span>
          </AuthFooter>
        </AuthCard>
      </AuthLayout>
    );
  }

  if (!identity.mobilityPartner) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <Card className="w-full max-w-lg rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
          <Card.Header>
            <Card.Title className="text-xl font-semibold">Mobility Partner Registration</Card.Title>
          </Card.Header>
          <Card.Content>
            <Form onSubmit={handleOnboard} className="flex flex-col gap-3">
              <AppInput
                name="fullName"
                label="Full Name"
                placeholder="Full Name"
                isRequired
                value={fullName}
                onChange={setFullName}
              />
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted">Operating Area</span>
                  <AppButton
                    size="sm"
                    variant="secondary"
                    isLoading={locating}
                    loadingText="Locating..."
                    onPress={() => void handleDetectServiceLocation()}
                  >
                    Use Current GPS
                  </AppButton>
                </div>
                <AppInput
                  name="city"
                  label="Operating City"
                  placeholder="Enter your operating city"
                  isRequired
                  value={city}
                  onChange={(val) => {
                    setCity(val);
                    setServiceLocation(null);
                  }}
                />
                {serviceLocation ? (
                  <MapPreview point={serviceLocation} label={city.trim() || 'Service Area'} compact />
                ) : null}
              </div>
              <div className="flex flex-wrap gap-4 py-1">
                <AppCheckbox
                  label="Delivery Partner"
                  isSelected={enableDelivery}
                  onChange={setEnableDelivery}
                />
                <AppCheckbox
                  label="Passenger Ride Partner"
                  isSelected={enableRide}
                  onChange={setEnableRide}
                />
              </div>
              <AppSelect
                label="Vehicle Type"
                value={vehicleType}
                onChange={setVehicleType}
                options={[
                  { value: 'motorcycle', label: 'Motorcycle' },
                  { value: 'scooter', label: 'Scooter' },
                  { value: 'bicycle', label: 'Bicycle' },
                  { value: 'car', label: 'Car' },
                  { value: 'van', label: 'Van' },
                ]}
              />
              <AppInput
                name="vehicleMake"
                label="Vehicle Make"
                placeholder="Vehicle Make (e.g. Honda)"
                isRequired
                value={vehicleMake}
                onChange={setVehicleMake}
              />
              <AppInput
                name="vehicleModel"
                label="Vehicle Model"
                placeholder="Vehicle Model (e.g. Activa)"
                isRequired
                value={vehicleModel}
                onChange={setVehicleModel}
              />
              <AppInput
                name="registrationNumber"
                label="Registration Number"
                placeholder="Registration Number (e.g. KA01AB1234)"
                isRequired
                value={registrationNumber}
                onChange={setRegistrationNumber}
              />
              <AppButton type="submit" variant="primary" className="mt-1 w-full">
                Submit Partner Application
              </AppButton>
            </Form>
          </Card.Content>
        </Card>
      </div>
    );
  }

  return (
    <AppShell
      appName="Mobility Partner"
      badgeText={
        identity.mobilityPartner.isOnline
          ? 'Online'
          : `Offline · ${identity.mobilityPartner.verificationStatus}`
      }
      userLabel={identity.mobilityPartner.fullName}
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      onSignOut={async () => {
        await driverAuthClient.signOut();
        setIdentity(null);
      }}
    >
      <div className="mb-4 flex items-center justify-between rounded-2xl border border-border bg-surface p-4">
        <div>
          <p className="text-sm font-medium text-foreground">
            Duty Status: {identity.mobilityPartner.isOnline ? 'Online & Ready' : 'Offline'}
          </p>
          <p className="text-xs text-muted">
            Approved Capabilities: {identity.mobilityPartner.capabilities.join(', ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AppButton
            size="sm"
            variant="secondary"
            isLoading={locating}
            loadingText="Updating GPS..."
            onPress={async () => {
              setLocating(true);
              try {
                const detected = await detectCurrentLocation();
                if (!detected) {
                  appToast.danger('GPS unavailable', 'Allow location access in your browser.');
                  return;
                }
                await driverApi.post('/partners/location', {
                  latitude: detected.latitude,
                  longitude: detected.longitude,
                });
                setStatusMessage(`Live GPS updated (${detected.city || detected.displayName})`);
              } catch (err) {
                appToast.danger(
                  'GPS update failed',
                  err instanceof Error ? err.message : 'Unable to send location',
                );
              } finally {
                setLocating(false);
              }
            }}
          >
            Update Live GPS
          </AppButton>
          <Button
            size="sm"
            variant={identity.mobilityPartner.isOnline ? 'danger-soft' : 'primary'}
            isDisabled={
              !identity.mobilityPartner.isOnline &&
              identity.mobilityPartner.verificationStatus !== 'approved'
            }
            onPress={handleToggleOnline}
          >
            {identity.mobilityPartner.isOnline ? 'Go Offline' : 'Go Online'}
          </Button>
        </div>
      </div>

      {statusMessage ? (
        <div className="mb-4 rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success">
          {statusMessage}
        </div>
      ) : null}

      {activeNav === 'jobs' ? (
        <div className="space-y-4">
          {activeDeliveries.length > 0 ? (
            <div className="rounded-2xl border border-accent/40 bg-surface p-6 shadow-surface">
              <h2 className="text-lg font-semibold text-foreground">Active Deliveries</h2>
              <div className="mt-4 divide-y divide-separator">
                {activeDeliveries.map((job) => {
                  const pLat = Number(job.pickupLatitude);
                  const pLng = Number(job.pickupLongitude);
                  const dLat = Number(job.dropoffLatitude);
                  const dLng = Number(job.dropoffLongitude);
                  const pickupPt =
                    Number.isFinite(pLat) && Number.isFinite(pLng) && (pLat !== 0 || pLng !== 0)
                      ? { latitude: pLat, longitude: pLng }
                      : null;
                  const dropoffPt =
                    Number.isFinite(dLat) && Number.isFinite(dLng) && (dLat !== 0 || dLng !== 0)
                      ? { latitude: dLat, longitude: dLng }
                      : null;
                  return (
                  <div key={job.id} className="space-y-3 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Delivery #{job.id.slice(0, 8)} · {job.status.replace(/_/g, ' ').toUpperCase()}
                      </p>
                      <p className="text-xs text-muted">
                        Payout: {formatCurrency(job.payoutAmount, job.currency)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {job.status === 'accepted' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onPress={async () => {
                            try {
                              await driverApi.post(`/partners/deliveries/${job.id}/arrived-at-merchant`);
                              setStatusMessage('Marked arrived at store.');
                              await loadData();
                            } catch (err) {
                              appToast.danger('Update failed', err instanceof Error ? err.message : 'Error');
                            }
                          }}
                        >
                          Arrived at Store
                        </Button>
                      ) : null}
                      {job.status === 'accepted' || job.status === 'arrived_at_merchant' ? (
                        <Button
                          size="sm"
                          variant="primary"
                          onPress={async () => {
                            try {
                              await driverApi.post(`/partners/deliveries/${job.id}/pickup`);
                              setStatusMessage('Order marked picked up!');
                              await loadData();
                            } catch (err) {
                              appToast.danger('Pickup failed', err instanceof Error ? err.message : 'Error');
                            }
                          }}
                        >
                          Confirm Pickup
                        </Button>
                      ) : null}
                      {job.status === 'picked_up' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onPress={async () => {
                            try {
                              await driverApi.post(`/partners/deliveries/${job.id}/arrived-at-customer`);
                              setStatusMessage('Customer notified of arrival.');
                              await loadData();
                            } catch (err) {
                              appToast.danger('Update failed', err instanceof Error ? err.message : 'Error');
                            }
                          }}
                        >
                          Arrived at Customer
                        </Button>
                      ) : null}
                      {job.status === 'picked_up' || job.status === 'arrived_at_customer' ? (
                        <Button
                          size="sm"
                          variant="primary"
                          onPress={async () => {
                            try {
                              await driverApi.post(`/partners/deliveries/${job.id}/complete`, {});
                              setStatusMessage('Delivery completed!');
                              await loadData();
                            } catch (err) {
                              appToast.danger('Completion failed', err instanceof Error ? err.message : 'Error');
                            }
                          }}
                        >
                          Complete Delivery
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {pickupPt || dropoffPt ? (
                    <MapPreview
                      point={pickupPt ?? dropoffPt}
                      label={job.pickupAddress || 'Merchant Pickup'}
                      secondaryPoint={pickupPt && dropoffPt ? dropoffPt : null}
                      secondaryLabel={job.dropoffAddress || 'Customer Dropoff'}
                      statusLabel={job.status.replace(/_/g, ' ')}
                      compact
                    />
                  ) : null}
                  <DriverStopsChecklist jobId={job.id} onCompleted={loadData} />
                  </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
            <h2 className="text-lg font-semibold text-foreground">Available Delivery Jobs</h2>
            <div className="mt-4 divide-y divide-separator">
              {deliveryJobs.length === 0 ? (
                <p className="py-4 text-sm text-muted">No pending delivery jobs right now.</p>
              ) : (
                deliveryJobs.map((job) => (
                  <div key={job.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Delivery #{job.id.slice(0, 8)} · {formatDistanceKm(job.estimatedDistanceKm)}
                      </p>
                      <p className="text-xs text-muted">
                        Payout: {formatCurrency(job.payoutAmount, job.currency)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onPress={async () => {
                        try {
                          await driverApi.post(`/partners/deliveries/${job.id}/accept`);
                          setStatusMessage('Delivery job accepted!');
                          await loadData();
                        } catch (err) {
                          appToast.danger('Accept failed', err instanceof Error ? err.message : 'Error');
                        }
                      }}
                    >
                      Accept Job
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {activeNav === 'rides' ? (
        <div className="space-y-4">
          {activeTrip ? (
            <div className="rounded-2xl border border-accent/40 bg-surface p-6 shadow-surface">
              <h2 className="text-lg font-semibold text-foreground">
                Active Ride · {activeTrip.status.replace(/_/g, ' ').toUpperCase()}
              </h2>
              <p className="mt-1 text-sm text-foreground">
                {activeTrip.pickupAddress} → {activeTrip.dropoffAddress}
              </p>
              <p className="text-xs text-muted">
                Est. {formatCurrency(activeTrip.estimatedFare, activeTrip.currency)}
              </p>
              <div className="mt-4 flex flex-wrap items-end gap-2">
                {activeTrip.status !== 'in_progress' ? (
                  <>
                    {activeTrip.status !== 'partner_arrived' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onPress={async () => {
                          try {
                            await driverApi.post(`/rides/trips/${activeTrip.id}/arrived`);
                            setStatusMessage('Passenger notified of arrival.');
                            await loadData();
                          } catch (err) {
                            appToast.danger('Update failed', err instanceof Error ? err.message : 'Error');
                          }
                        }}
                      >
                        Arrived at Pickup
                      </Button>
                    ) : null}
                    <div className="w-40">
                      <AppInput
                        name="startPin"
                        label="Start PIN"
                        placeholder="4-digit PIN"
                        value={startPin}
                        onChange={setStartPin}
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onPress={async () => {
                        try {
                          await driverApi.post(`/rides/trips/${activeTrip.id}/start`, {
                            startPin: startPin.trim(),
                          });
                          setStartPin('');
                          setStatusMessage('Ride started!');
                          await loadData();
                        } catch (err) {
                          appToast.danger('Start failed', err instanceof Error ? err.message : 'Error');
                        }
                      }}
                    >
                      Start Ride
                    </Button>
                    <Button
                      size="sm"
                      variant="danger-soft"
                      onPress={async () => {
                        try {
                          await driverApi.post(`/rides/trips/${activeTrip.id}/cancel`, {
                            reason: 'Cancelled by driver',
                          });
                          setStatusMessage('Ride cancelled.');
                          await loadData();
                        } catch (err) {
                          appToast.danger('Cancel failed', err instanceof Error ? err.message : 'Error');
                        }
                      }}
                    >
                      Cancel Ride
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    onPress={async () => {
                      try {
                        await driverApi.post(`/rides/trips/${activeTrip.id}/complete`, {});
                        setStatusMessage('Ride completed!');
                        await loadData();
                      } catch (err) {
                        appToast.danger('Complete failed', err instanceof Error ? err.message : 'Error');
                      }
                    }}
                  >
                    Complete Ride
                  </Button>
                )}
              </div>
            </div>
          ) : null}

          <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
            <h2 className="text-lg font-semibold text-foreground">Passenger Ride Requests</h2>
            <div className="mt-4 divide-y divide-separator">
              {rideRequests.length === 0 ? (
                <p className="py-4 text-sm text-muted">No active passenger ride requests.</p>
              ) : (
                rideRequests.map((ride) => (
                  <div key={ride.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {ride.pickupAddress} → {ride.dropoffAddress}
                      </p>
                      <p className="text-xs text-muted">
                        {formatDistanceKm(ride.estimatedDistanceKm)} · Est.{' '}
                        {formatCurrency(ride.estimatedFare, ride.currency)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      isDisabled={Boolean(activeTrip)}
                      onPress={async () => {
                        try {
                          await driverApi.post(`/rides/${ride.id}/accept`);
                          setStatusMessage('Ride request accepted!');
                          await loadData();
                        } catch (err) {
                          appToast.danger('Accept failed', err instanceof Error ? err.message : 'Error');
                        }
                      }}
                    >
                      Accept Ride
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {activeNav === 'earnings' ? (
        <div className="space-y-5">
          <DriverPayoutsPanel />
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
          <h2 className="text-lg font-semibold text-foreground">Earnings Ledger</h2>
          <div className="mt-4 divide-y divide-separator">
            {earnings.length === 0 ? (
              <p className="py-4 text-sm text-muted">No settled earnings yet.</p>
            ) : (
              earnings.map((e) => (
                <div key={e.id} className="flex items-center justify-between py-3">
                  <span className="text-sm font-medium text-foreground capitalize">
                    {e.sourceType}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatCurrency(e.netAmount, e.currency)}
                  </span>
                </div>
              ))
            )}
          </div>
          </div>
        </div>
      ) : null}

      {activeNav === 'devices' ? (
        <DeviceSessionsPanel
          sessions={sessions}
          onRevokeSession={async (sessionId) => {
            await driverApi.delete(`/devices/sessions/${sessionId}`);
            await loadData();
          }}
          onRevokeOtherSessions={async () => {
            await driverApi.post('/devices/sessions/revoke-others');
            await loadData();
          }}
        />
      ) : null}
    </AppShell>
  );
}
