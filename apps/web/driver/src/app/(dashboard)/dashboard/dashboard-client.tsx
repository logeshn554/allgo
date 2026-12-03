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
  PhoneNumberForm,
  appToast,
  renderNextLink,
  type SessionRow,
} from '@org/ui-web';
import type { AuthenticatedIdentity } from '@org/types';
import { formatCurrency, formatDistanceKm } from '@org/utils';
import { driverApi, driverAuthClient } from '../../../lib/auth';

interface DeliveryJobRow {
  id: string;
  orderId: string;
  status: string;
  estimatedDistanceKm: number;
  payoutAmount: string;
  currency: string;
}

interface RideRequestRow {
  id: string;
  pickupAddress: string;
  dropoffAddress: string;
  estimatedDistanceKm: number;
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
  const [city, setCity] = useState('Bengaluru');
  const [enableDelivery, setEnableDelivery] = useState(true);
  const [enableRide, setEnableRide] = useState(true);
  const [vehicleType, setVehicleType] = useState('motorcycle');
  const [vehicleMake, setVehicleMake] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');

  // Partner data
  const [deliveryJobs, setDeliveryJobs] = useState<DeliveryJobRow[]>([]);
  const [rideRequests, setRideRequests] = useState<RideRequestRow[]>([]);
  const [earnings, setEarnings] = useState<EarningRow[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  const loadData = useCallback(async () => {
    try {
      const me = await driverApi.getMe();
      setIdentity(me);
      if (me.mobilityPartner) {
        const [jobs, rides, earn, sess] = await Promise.all([
          driverApi.get<DeliveryJobRow[]>('/partners/deliveries/available'),
          driverApi.get<RideRequestRow[]>('/rides/available'),
          driverApi.get<EarningRow[]>('/partners/earnings'),
          driverApi.get<SessionRow[]>('/devices/sessions'),
        ]);
        setDeliveryJobs(jobs);
        setRideRequests(rides);
        setEarnings(earn);
        setSessions(sess);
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

  async function handleOnboard(e: FormEvent) {
    e.preventDefault();
    const capabilities: string[] = [];
    if (enableDelivery) capabilities.push('delivery');
    if (enableRide) capabilities.push('ride');
    if (capabilities.length === 0) capabilities.push('delivery');

    await driverApi.post('/partners/onboard', {
      fullName,
      city,
      serviceLatitude: 12.9716,
      serviceLongitude: 77.5946,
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
  }

  async function handleToggleOnline() {
    if (!identity?.mobilityPartner) return;
    await driverApi.patch('/partners/availability', {
      isOnline: !identity.mobilityPartner.isOnline,
    });
    await loadData();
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
              <AppInput
                name="city"
                label="Operating City"
                placeholder="Operating City"
                isRequired
                value={city}
                onChange={setCity}
              />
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
        <Button
          size="sm"
          variant={identity.mobilityPartner.isOnline ? 'danger-soft' : 'primary'}
          onPress={handleToggleOnline}
        >
          {identity.mobilityPartner.isOnline ? 'Go Offline' : 'Go Online'}
        </Button>
      </div>

      {statusMessage ? (
        <div className="mb-4 rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success">
          {statusMessage}
        </div>
      ) : null}

      {activeNav === 'jobs' ? (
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
                      await driverApi.post(`/partners/deliveries/${job.id}/accept`);
                      setStatusMessage('Delivery job accepted!');
                      await loadData();
                    }}
                  >
                    Accept Job
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {activeNav === 'rides' ? (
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
                    onPress={async () => {
                      await driverApi.post(`/rides/${ride.id}/accept`);
                      setStatusMessage('Ride request accepted!');
                      await loadData();
                    }}
                  >
                    Accept Ride
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {activeNav === 'earnings' ? (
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
