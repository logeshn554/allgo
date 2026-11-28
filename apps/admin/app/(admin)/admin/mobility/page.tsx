'use client';

import { AdminDataView } from '@/components/common/AdminDataView';
import { MobilityFaresTab } from '@/components/mobility/MobilityFaresTab';
import { MobilitySosModal } from '@/components/mobility/MobilitySosModal';
import { MobilityStats } from '@/components/mobility/MobilityStats';
import { RideDetailModal } from '@/components/mobility/RideDetailModal';
import { adminApi } from '@/lib/api-client';
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StatusBadge,
  Switch,
} from '@allgo/ui';
import { Alert02Icon, MoreVerticalIcon, ViewIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useEffect, useMemo, useState } from 'react';

const RIDE_STATUS_ITEMS = {
  ALL: 'All Statuses',
  REQUESTED: 'Requested',
  ACCEPTED: 'Accepted',
  ARRIVED: 'Arrived',
  STARTED: 'In Progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const VEHICLE_TYPE_ITEMS = {
  ALL: 'All Vehicles',
  AUTO: 'Auto Rickshaw',
  BIKE: 'Bike Taxi',
  MINI: 'Mini Cab',
  SEDAN: 'Sedan',
  SUV: 'SUV',
};

const PARCEL_STATUS_ITEMS = {
  ALL: 'All Statuses',
  BOOKED: 'Booked',
  PARTNER_ASSIGNED: 'Assigned',
  PICKED_UP: 'Picked Up',
  IN_TRANSIT: 'In Transit',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

const SOS_STATUS_ITEMS = {
  ALL: 'All Alerts',
  TRIGGERED: 'Triggered (Open)',
  RESOLVED: 'Resolved',
  FALSE_ALARM: 'False Alarm',
};

export default function MobilityOperationsPage() {
  const [activeTab, setActiveTab] = useState<
    'rides' | 'parcels' | 'hire_driver' | 'fares' | 'sos' | 'flags'
  >('rides');

  const [stats, setStats] = useState({
    totalRides: 0,
    activeRides: 0,
    completedRides: 0,
    totalParcels: 0,
    totalHireDriverBookings: 0,
    openSosAlerts: 0,
  });

  const [rides, setRides] = useState<any[]>([]);
  const [parcels, setParcels] = useState<any[]>([]);
  const [hireDriverBookings, setHireDriverBookings] = useState<any[]>([]);
  const [faresData, setFaresData] = useState<{ rideFares: any[]; parcelFares: any[] }>({
    rideFares: [],
    parcelFares: [],
  });
  const [sosEvents, setSosEvents] = useState<any[]>([]);
  const [featureFlags, setFeatureFlags] = useState<any[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [rideStatusFilter, setRideStatusFilter] = useState('ALL');
  const [rideVehicleFilter, setRideVehicleFilter] = useState('ALL');
  const [parcelStatusFilter, setParcelStatusFilter] = useState('ALL');
  const [sosStatusFilter, setSosStatusFilter] = useState('ALL');

  // Detail Sheets / Modals
  const [selectedRideDetail, setSelectedRideDetail] = useState<any | null>(null);
  const [isLoadingRideDetail, setIsLoadingRideDetail] = useState(false);
  const [inspectRecord, setInspectRecord] = useState<{
    kind: 'parcel' | 'hire_driver' | 'sos' | 'flag';
    data: any;
  } | null>(null);

  // SOS resolution dialog state
  const [selectedSos, setSelectedSos] = useState<any | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isResolving, setIsResolving] = useState(false);

  const fetchAllData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [s, r, p, hd, f, sos, flags] = await Promise.all([
        adminApi.getMobilityStats().catch(() => null),
        adminApi.getMobilityRides().catch(() => []),
        adminApi.getMobilityParcels().catch(() => []),
        adminApi.getMobilityHireDriver().catch(() => []),
        adminApi.getMobilityFares().catch(() => ({ rideFares: [], parcelFares: [] })),
        adminApi.getMobilitySosEvents().catch(() => []),
        adminApi.getMobilityFeatureFlags().catch(() => []),
      ]);

      if (s) setStats(s);
      setRides(r || []);
      setParcels(p || []);
      setHireDriverBookings(hd || []);
      setFaresData(f || { rideFares: [], parcelFares: [] });
      setSosEvents(sos || []);
      setFeatureFlags(flags || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load mobility operations');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllData();
  }, [fetchAllData]);

  const handleViewRide = useCallback(async (rideId: string) => {
    setIsLoadingRideDetail(true);
    try {
      const detail = await adminApi.getMobilityRideDetail(rideId);
      setSelectedRideDetail(detail);
    } catch (err: any) {
      alert(err?.message || 'Failed to load ride details');
    } finally {
      setIsLoadingRideDetail(false);
    }
  }, []);

  const handleResolveSos = async (status: 'RESOLVED' | 'FALSE_ALARM') => {
    if (!selectedSos) return;
    setIsResolving(true);
    try {
      await adminApi.resolveMobilitySos(selectedSos.id, resolutionNotes, status);
      setSelectedSos(null);
      setInspectRecord(null);
      setResolutionNotes('');
      await fetchAllData();
    } catch (err: any) {
      alert(err?.message || 'Failed to resolve SOS');
    } finally {
      setIsResolving(false);
    }
  };

  const handleToggleFlag = useCallback(
    async (
      stateCode: string,
      field: 'ridesEnabled' | 'hireDriverEnabled' | 'bikeTaxiEnabled',
      currentValue: boolean,
    ) => {
      try {
        await adminApi.updateMobilityFeatureFlags(stateCode, {
          [field]: !currentValue,
        });
        const updated = await adminApi.getMobilityFeatureFlags();
        setFeatureFlags(updated);
      } catch (err: any) {
        alert(err?.message || 'Failed to update feature flags');
      }
    },
    [],
  );

  const filteredRides = useMemo(
    () =>
      rides.filter((r) => {
        if (rideStatusFilter !== 'ALL' && r.status !== rideStatusFilter) return false;
        if (rideVehicleFilter !== 'ALL' && r.ride_type !== rideVehicleFilter) return false;
        return true;
      }),
    [rides, rideStatusFilter, rideVehicleFilter],
  );

  const filteredParcels = useMemo(
    () =>
      parcels.filter((p) => {
        if (parcelStatusFilter !== 'ALL' && p.status !== parcelStatusFilter) return false;
        return true;
      }),
    [parcels, parcelStatusFilter],
  );

  const filteredSos = useMemo(
    () =>
      sosEvents.filter((ev) => {
        if (sosStatusFilter !== 'ALL' && ev.status !== sosStatusFilter) return false;
        return true;
      }),
    [sosEvents, sosStatusFilter],
  );

  const rideColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'ride_number',
        header: 'Ride #',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">#{row.original.ride_number}</span>
        ),
      },
      {
        accessorKey: 'ride_type',
        header: 'Vehicle',
        cell: ({ row }) => (
          <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
            {row.original.ride_type}
          </Badge>
        ),
      },
      {
        id: 'customer',
        header: 'Customer',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-foreground">
              {row.original.customer_name || 'Customer'}
            </div>
            <div className="text-xs text-muted-foreground">{row.original.customer_phone}</div>
          </div>
        ),
      },
      {
        id: 'driver',
        header: 'Driver',
        cell: ({ row }) =>
          row.original.driver_name ? (
            <div>
              <div className="font-medium text-foreground">{row.original.driver_name}</div>
              <div className="text-xs text-muted-foreground">{row.original.driver_phone}</div>
            </div>
          ) : (
            <span className="text-muted-foreground text-xs italic">Unassigned</span>
          ),
      },
      {
        id: 'route',
        header: 'Pickup / Dropoff',
        cell: ({ row }) => (
          <div className="max-w-[220px]">
            <div className="truncate text-xs">Pickup: {row.original.pickup_address}</div>
            <div className="truncate text-xs text-muted-foreground mt-0.5">
              Drop: {row.original.drop_address}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'total_fare_inr',
        header: 'Total Fare',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">
            ₹{Number(row.original.total_fare_inr || 0).toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => void handleViewRide(row.original.id)}
              disabled={isLoadingRideDetail}
            >
              <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
              <span>Details</span>
            </Button>
          </div>
        ),
      },
    ],
    [handleViewRide, isLoadingRideDetail],
  );

  const parcelColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'parcel_number',
        header: 'Parcel #',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">#{row.original.parcel_number}</span>
        ),
      },
      {
        accessorKey: 'package_category',
        header: 'Category',
        cell: ({ row }) => (
          <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
            {row.original.package_category}
          </Badge>
        ),
      },
      {
        accessorKey: 'estimated_weight_kg',
        header: 'Weight',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs">
            {Number(row.original.estimated_weight_kg || 1).toFixed(1)} kg
          </span>
        ),
      },
      {
        id: 'sender',
        header: 'Sender',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-foreground">
              {row.original.sender_name || 'Sender'}
            </div>
            <div className="text-xs text-muted-foreground">{row.original.sender_phone}</div>
          </div>
        ),
      },
      {
        id: 'recipient',
        header: 'Recipient',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-foreground">{row.original.recipient_name}</div>
            <div className="text-xs text-muted-foreground">{row.original.recipient_phone}</div>
          </div>
        ),
      },
      {
        accessorKey: 'total_amount_inr',
        header: 'Amount',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">
            ₹{Number(row.original.total_amount_inr || 0).toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setInspectRecord({ kind: 'parcel', data: row.original })}
            >
              <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
              <span>View</span>
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const hireDriverColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'booking_number',
        header: 'Booking #',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">#{row.original.booking_number}</span>
        ),
      },
      {
        id: 'customer',
        header: 'Customer',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-foreground">
              {row.original.customer_name || 'Customer'}
            </div>
            <div className="text-xs text-muted-foreground">{row.original.customer_phone}</div>
          </div>
        ),
      },
      {
        id: 'driver',
        header: 'Chauffeur',
        cell: ({ row }) =>
          row.original.driver_name ? (
            <div>
              <div className="font-medium text-foreground">{row.original.driver_name}</div>
              <div className="text-xs text-muted-foreground">{row.original.driver_phone}</div>
            </div>
          ) : (
            <span className="text-muted-foreground text-xs italic">Unassigned</span>
          ),
      },
      {
        id: 'vehicle',
        header: 'Vehicle / Transmission',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-foreground">
              {row.original.customer_vehicle_make_model ||
                row.original.vehicle_make_model ||
                'Customer Car'}
            </div>
            <div className="text-xs font-semibold text-muted-foreground">
              {row.original.customer_vehicle_transmission ||
                row.original.transmission_type ||
                'MANUAL'}{' '}
              • {row.original.customer_vehicle_fuel_type || 'PETROL'}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'pricing_model',
        header: 'Pricing Model',
        cell: ({ row }) => (
          <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
            {row.original.pricing_model || 'HOURLY'}
          </Badge>
        ),
      },
      {
        accessorKey: 'total_fare_inr',
        header: 'Total Fare',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">
            ₹{Number(row.original.total_fare_inr || 0).toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setInspectRecord({ kind: 'hire_driver', data: row.original })}
            >
              <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
              <span>View</span>
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const sosColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Triggered',
        cell: ({ row }) => (
          <span
            className={`font-semibold text-xs ${row.original.status === 'TRIGGERED' ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {new Date(row.original.created_at).toLocaleString()}
          </span>
        ),
      },
      {
        accessorKey: 'ride_number',
        header: 'Ride #',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">#{row.original.ride_number}</span>
        ),
      },
      {
        id: 'reporter',
        header: 'Reporter',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-foreground">{row.original.reporter_name}</div>
            <div className="text-xs text-muted-foreground">{row.original.reporter_phone}</div>
          </div>
        ),
      },
      {
        id: 'gps',
        header: 'GPS Coordinates',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.latitude?.toFixed(5)}, {row.original.longitude?.toFixed(5)}
          </span>
        ),
      },
      {
        accessorKey: 'reason',
        header: 'Alert Reason',
        cell: ({ row }) => (
          <span className="text-xs text-foreground">
            {row.original.reason || 'Customer panic SOS button pressed'}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge variant={row.original.status === 'TRIGGERED' ? 'destructive' : 'default'}>
            {row.original.status}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Action</div>,
        cell: ({ row }) => {
          const ev = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setInspectRecord({ kind: 'sos', data: ev })}
              >
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
                <span>View</span>
              </Button>
              {ev.status === 'TRIGGERED' && (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                    <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => {
                        setSelectedSos(ev);
                        setResolutionNotes('');
                      }}
                    >
                      <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-4" />
                      Resolve SOS Alert
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        },
      },
    ],
    [],
  );

  const flagColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'state_name',
        header: 'State',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">{row.original.state_name}</span>
        ),
      },
      {
        accessorKey: 'state_code',
        header: 'State Code',
        cell: ({ row }) => (
          <span className="font-bold text-foreground font-mono">{row.original.state_code}</span>
        ),
      },
      {
        id: 'rides_enabled',
        header: 'Rides (Cab / Auto)',
        cell: ({ row }) => {
          const ff = row.original;
          return (
            <div className="flex items-center gap-2">
              <Switch
                checked={ff.rides_enabled}
                onCheckedChange={() =>
                  void handleToggleFlag(ff.state_code, 'ridesEnabled', ff.rides_enabled)
                }
              />
              <Badge variant={ff.rides_enabled ? 'default' : 'secondary'}>
                {ff.rides_enabled ? 'ALLOWED' : 'DISABLED'}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'bike_taxi_enabled',
        header: 'Bike Taxi Clearance',
        cell: ({ row }) => {
          const ff = row.original;
          return (
            <div className="flex items-center gap-2">
              <Switch
                checked={ff.bike_taxi_enabled}
                onCheckedChange={() =>
                  void handleToggleFlag(ff.state_code, 'bikeTaxiEnabled', ff.bike_taxi_enabled)
                }
              />
              <Badge variant={ff.bike_taxi_enabled ? 'default' : 'secondary'}>
                {ff.bike_taxi_enabled ? 'ALLOWED' : 'PROHIBITED'}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'hire_driver_enabled',
        header: 'Hire-Driver Permission',
        cell: ({ row }) => {
          const ff = row.original;
          return (
            <div className="flex items-center gap-2">
              <Switch
                checked={ff.hire_driver_enabled}
                onCheckedChange={() =>
                  void handleToggleFlag(ff.state_code, 'hireDriverEnabled', ff.hire_driver_enabled)
                }
              />
              <Badge variant={ff.hire_driver_enabled ? 'default' : 'secondary'}>
                {ff.hire_driver_enabled ? 'ALLOWED' : 'DISABLED'}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Details</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setInspectRecord({ kind: 'flag', data: row.original })}
            >
              <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
              <span>View</span>
            </Button>
          </div>
        ),
      },
    ],
    [handleToggleFlag],
  );

  return (
    <AdminDataView
      title="Mobility & Parcel Operations Control Center"
      subtitle="Multi-vehicle ride dispatch, city courier parcels, designated driver duties, and regulatory state compliance"
      onRefresh={() => void fetchAllData()}
      refreshLabel="Refresh Operations"
      summary={<MobilityStats stats={stats} />}
      activeTab={activeTab}
      onTabChange={(v) => setActiveTab(v as any)}
      tabs={[
        {
          value: 'rides',
          label: 'Rides Radar',
          count: rides.length,
          data: filteredRides,
          columns: rideColumns,
          loading: isLoading,
          error,
          emptyMessage: 'No rides recorded yet.',
          itemLabel: 'rides',
          searchPlaceholder: 'Search ride #, customer, driver, or address...',
          searchPredicate: (r, q) =>
            String(r.ride_number || '')
              .toLowerCase()
              .includes(q) ||
            (r.customer_name || '').toLowerCase().includes(q) ||
            (r.customer_phone || '').toLowerCase().includes(q) ||
            (r.driver_name || '').toLowerCase().includes(q) ||
            (r.pickup_address || '').toLowerCase().includes(q) ||
            (r.drop_address || '').toLowerCase().includes(q),
          filters: [
            {
              key: 'status',
              value: rideStatusFilter,
              items: RIDE_STATUS_ITEMS,
              onChange: (v) => setRideStatusFilter(v || 'ALL'),
              placeholder: 'All Statuses',
            },
            {
              key: 'vehicle',
              value: rideVehicleFilter,
              items: VEHICLE_TYPE_ITEMS,
              onChange: (v) => setRideVehicleFilter(v || 'ALL'),
              placeholder: 'All Vehicles',
            },
          ],
        },
        {
          value: 'parcels',
          label: 'Parcel Courier',
          count: parcels.length,
          data: filteredParcels,
          columns: parcelColumns,
          loading: isLoading,
          error,
          emptyMessage: 'No parcels recorded yet.',
          itemLabel: 'parcels',
          searchPlaceholder: 'Search parcel #, sender, recipient, or category...',
          searchPredicate: (p, q) =>
            String(p.parcel_number || '')
              .toLowerCase()
              .includes(q) ||
            (p.sender_name || '').toLowerCase().includes(q) ||
            (p.recipient_name || '').toLowerCase().includes(q) ||
            (p.package_category || '').toLowerCase().includes(q),
          filters: [
            {
              key: 'status',
              value: parcelStatusFilter,
              items: PARCEL_STATUS_ITEMS,
              onChange: (v) => setParcelStatusFilter(v || 'ALL'),
              placeholder: 'All Statuses',
            },
          ],
        },
        {
          value: 'hire_driver',
          label: 'Hire Driver',
          count: hireDriverBookings.length,
          data: hireDriverBookings,
          columns: hireDriverColumns,
          loading: isLoading,
          error,
          emptyMessage: 'No hire driver bookings recorded yet.',
          itemLabel: 'bookings',
          searchPlaceholder: 'Search booking #, customer, chauffeur, or vehicle...',
          searchPredicate: (b, q) =>
            String(b.booking_number || '')
              .toLowerCase()
              .includes(q) ||
            (b.customer_name || '').toLowerCase().includes(q) ||
            (b.driver_name || '').toLowerCase().includes(q) ||
            (b.customer_vehicle_make_model || b.vehicle_make_model || '').toLowerCase().includes(q),
        },
        {
          value: 'fares',
          label: 'Pricing & Slabs',
          render: () => <MobilityFaresTab faresData={faresData} />,
        },
        {
          value: 'sos',
          label: 'Safety & SOS',
          count: sosEvents.length,
          data: filteredSos,
          columns: sosColumns,
          loading: isLoading,
          error,
          emptyMessage: 'No SOS emergency events recorded.',
          itemLabel: 'alerts',
          searchPlaceholder: 'Search ride #, reporter name, phone, or reason...',
          searchPredicate: (ev, q) =>
            String(ev.ride_number || '')
              .toLowerCase()
              .includes(q) ||
            (ev.reporter_name || '').toLowerCase().includes(q) ||
            (ev.reporter_phone || '').toLowerCase().includes(q) ||
            (ev.reason || '').toLowerCase().includes(q),
          filters: [
            {
              key: 'sosStatus',
              value: sosStatusFilter,
              items: SOS_STATUS_ITEMS,
              onChange: (v) => setSosStatusFilter(v || 'ALL'),
              placeholder: 'All Alerts',
            },
          ],
        },
        {
          value: 'flags',
          label: 'Regulatory',
          count: featureFlags.length,
          data: featureFlags,
          columns: flagColumns,
          loading: isLoading,
          error,
          emptyMessage: 'No state regulatory flags configured.',
          itemLabel: 'states',
          searchPlaceholder: 'Search state name or state code...',
          searchPredicate: (ff, q) =>
            (ff.state_name || '').toLowerCase().includes(q) ||
            (ff.state_code || '').toLowerCase().includes(q),
        },
      ]}
    >
      {/* Detail Sheet for Parcel / Hire Driver / SOS / Regulatory Flag */}
      <Sheet open={Boolean(inspectRecord)} onOpenChange={(open) => !open && setInspectRecord(null)}>
        <SheetContent side="right" className="sm:max-w-lg overflow-y-auto">
          {inspectRecord?.kind === 'parcel' && (
            <>
              <SheetHeader>
                <SheetTitle>Parcel #{inspectRecord.data.parcel_number}</SheetTitle>
                <SheetDescription>
                  Category: {inspectRecord.data.package_category} •{' '}
                  {Number(inspectRecord.data.estimated_weight_kg || 1).toFixed(1)} kg
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Status</span>
                  <StatusBadge status={inspectRecord.data.status} />
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Sender</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.sender_name || 'Sender'}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {inspectRecord.data.sender_phone}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Recipient</div>
                    <div className="font-medium mt-0.5">{inspectRecord.data.recipient_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {inspectRecord.data.recipient_phone}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Assigned Courier</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.courier_name || 'Unassigned'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Total Amount</div>
                    <div className="font-semibold mt-0.5">
                      ₹{Number(inspectRecord.data.total_amount_inr || 0).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {inspectRecord?.kind === 'hire_driver' && (
            <>
              <SheetHeader>
                <SheetTitle>Hire-Driver #{inspectRecord.data.booking_number}</SheetTitle>
                <SheetDescription>
                  Pricing Model: {inspectRecord.data.pricing_model || 'HOURLY'}
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Booking Status</span>
                  <StatusBadge status={inspectRecord.data.status} />
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Customer</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.customer_name || 'Customer'}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {inspectRecord.data.customer_phone}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Chauffeur</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.driver_name || 'Unassigned'}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {inspectRecord.data.driver_phone || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Vehicle</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.customer_vehicle_make_model ||
                        inspectRecord.data.vehicle_make_model ||
                        'Customer Car'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Total Fare</div>
                    <div className="font-semibold mt-0.5">
                      ₹{Number(inspectRecord.data.total_fare_inr || 0).toFixed(2)}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Pickup Address</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.pickup_address || '—'}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {inspectRecord?.kind === 'sos' && (
            <>
              <SheetHeader>
                <SheetTitle className="text-destructive">
                  SOS Incident — Ride #{inspectRecord.data.ride_number}
                </SheetTitle>
                <SheetDescription>
                  Triggered at {new Date(inspectRecord.data.created_at).toLocaleString()}
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Alert Status</span>
                  <Badge
                    variant={inspectRecord.data.status === 'TRIGGERED' ? 'destructive' : 'default'}
                  >
                    {inspectRecord.data.status}
                  </Badge>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Reporter</div>
                    <div className="font-medium mt-0.5">{inspectRecord.data.reporter_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {inspectRecord.data.reporter_phone}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">GPS Coordinates</div>
                    <div className="font-mono text-xs mt-1">
                      {inspectRecord.data.latitude?.toFixed(5)},{' '}
                      {inspectRecord.data.longitude?.toFixed(5)}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Reason</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.reason || 'Customer panic SOS button pressed'}
                    </div>
                  </div>
                  {inspectRecord.data.resolution_notes && (
                    <div className="col-span-2">
                      <div className="text-xs text-muted-foreground">Resolution Notes</div>
                      <div className="font-medium mt-0.5">
                        {inspectRecord.data.resolution_notes}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {inspectRecord.data.status === 'TRIGGERED' && (
                <SheetFooter className="border-t border-border mt-6 pt-4">
                  <Button
                    variant="destructive"
                    onClick={() => {
                      setSelectedSos(inspectRecord.data);
                      setResolutionNotes('');
                    }}
                  >
                    Resolve SOS Incident
                  </Button>
                </SheetFooter>
              )}
            </>
          )}

          {inspectRecord?.kind === 'flag' && (
            <>
              <SheetHeader>
                <SheetTitle>
                  {inspectRecord.data.state_name} ({inspectRecord.data.state_code})
                </SheetTitle>
                <SheetDescription>State Transport Regulatory Clearances</SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <Separator />
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span>Rides (Cab / Auto)</span>
                    <Badge variant={inspectRecord.data.rides_enabled ? 'default' : 'secondary'}>
                      {inspectRecord.data.rides_enabled ? 'ALLOWED' : 'DISABLED'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Bike Taxi Clearance</span>
                    <Badge variant={inspectRecord.data.bike_taxi_enabled ? 'default' : 'secondary'}>
                      {inspectRecord.data.bike_taxi_enabled ? 'ALLOWED' : 'PROHIBITED'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Hire-Driver Permission</span>
                    <Badge
                      variant={inspectRecord.data.hire_driver_enabled ? 'default' : 'secondary'}
                    >
                      {inspectRecord.data.hire_driver_enabled ? 'ALLOWED' : 'DISABLED'}
                    </Badge>
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <RideDetailModal
        selectedRideDetail={selectedRideDetail}
        onClose={() => setSelectedRideDetail(null)}
      />

      <MobilitySosModal
        selectedSos={selectedSos}
        resolutionNotes={resolutionNotes}
        setResolutionNotes={setResolutionNotes}
        onClose={() => setSelectedSos(null)}
        onResolve={handleResolveSos}
        isResolving={isResolving}
      />
    </AdminDataView>
  );
}
