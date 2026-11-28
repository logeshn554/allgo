'use client';

import { AdminDataView } from '@/components/common/AdminDataView';
import { ParcelModals } from '@/components/parcels/ParcelModals';
import { ParcelStatsCards } from '@/components/parcels/ParcelStatsCards';
import { adminApi } from '@/lib/api-client';
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StatusBadge,
} from '@allgo/ui';
import {
  Edit02Icon,
  LinkSquare02Icon,
  MoreVerticalIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

const PARCEL_STATUS_ITEMS = {
  ALL: 'All Statuses',
  BOOKED: 'Booked',
  SEARCHING_FOR_PARTNER: 'Searching for Partner',
  PARTNER_ASSIGNED: 'Partner Assigned',
  ARRIVING_AT_PICKUP: 'Arriving at Pickup',
  PICKED_UP: 'Picked Up',
  IN_TRANSIT: 'In Transit',
  ARRIVING_AT_DESTINATION: 'Arriving at Destination',
  DELIVERED: 'Delivered',
  DELIVERY_FAILED: 'Delivery Failed',
  RETURN_INITIATED: 'Return Initiated',
  RETURNED_TO_SENDER: 'Returned to Sender',
  CANCELLED: 'Cancelled',
};

const PARCEL_TIER_ITEMS = {
  ALL: 'All Tiers',
  STANDARD: 'Standard',
  EXPRESS: 'Express',
  SAME_DAY: 'Same Day',
};

export default function ParcelsPage() {
  const [activeTab, setActiveTab] = useState<'parcels' | 'restrictions' | 'services'>('parcels');
  const [stats, setStats] = useState<any>(null);
  const [parcels, setParcels] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [restrictions, setRestrictions] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [selectedParcel, setSelectedParcel] = useState<any>(null);
  const [quickViewParcel, setQuickViewParcel] = useState<any>(null);
  const [inspectPolicy, setInspectPolicy] = useState<{
    kind: 'restriction' | 'service';
    data: any;
  } | null>(null);

  const [isForceModalOpen, setIsForceModalOpen] = useState<boolean>(false);
  const [forceTargetStatus, setForceTargetStatus] = useState<string>('DELIVERED');
  const [forceReason, setForceReason] = useState<string>('');
  const [submittingForce, setSubmittingForce] = useState<boolean>(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [statsRes, listRes, restRes, srvRes] = await Promise.all([
        adminApi.getParcelStats(),
        adminApi.listAdminParcels({
          status: statusFilter === 'ALL' ? undefined : statusFilter,
        }),
        adminApi.getParcelRestrictions(),
        adminApi.getParcelServices(),
      ]);

      setStats(statsRes);
      setParcels(listRes.parcels || []);
      setTotalCount(listRes.total || 0);
      setRestrictions(restRes || []);
      setServices(srvRes || []);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch parcel operations data');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const filteredParcels = useMemo(() => {
    if (tierFilter === 'ALL') return parcels;
    return parcels.filter((p) => (p.service_type || p.serviceType) === tierFilter);
  }, [parcels, tierFilter]);

  const parcelColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        id: 'tracking',
        header: 'Tracking #',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <span className="font-bold text-foreground font-mono text-xs">
              {p.tracking_number || p.trackingNumber || p.id.slice(0, 8)}
            </span>
          );
        },
      },
      {
        id: 'specs',
        header: 'Service & Specs',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div>
              <div className="font-medium text-foreground">{p.service_type || p.serviceType}</div>
              <div className="text-[11px] text-muted-foreground">
                {p.package_category || p.packageCategory} · {p.estimated_weight_kg || p.weightKg} kg
              </div>
            </div>
          );
        },
      },
      {
        id: 'sender',
        header: 'Sender / Pickup',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div>
              <div className="font-medium text-foreground">{p.sender_name || p.senderName}</div>
              <div className="text-[11px] text-muted-foreground max-w-[180px] truncate">
                {p.pickup_address || p.pickupAddress}
              </div>
            </div>
          );
        },
      },
      {
        id: 'recipient',
        header: 'Recipient / Drop',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div>
              <div className="font-medium text-foreground">
                {p.recipient_name || p.recipientName}
              </div>
              <div className="text-[11px] text-muted-foreground max-w-[180px] truncate">
                {p.drop_address || p.dropAddress}
              </div>
            </div>
          );
        },
      },
      {
        id: 'partner',
        header: 'Partner',
        cell: ({ row }) => {
          const p = row.original;
          return p.partner_id ? (
            <div>
              <span className="font-medium text-foreground">Assigned</span>
              <div className="text-[11px] text-muted-foreground">
                {p.partner_name || p.partner_id.slice(0, 8)}
              </div>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">Unassigned</span>
          );
        },
      },
      {
        id: 'fee',
        header: 'Fee (₹)',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <span className="font-bold text-foreground">
              ₹{Number(p.total_amount_inr || p.totalAmountInr || 0).toFixed(2)}
            </span>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setQuickViewParcel(p)}
              >
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
                <span>View</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                  <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-4" />
                  <span className="sr-only">Parcel actions</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setQuickViewParcel(p)}>
                    <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-4" />
                    Quick View
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href={`/admin/parcels/${p.id}`} />}>
                    <HugeiconsIcon icon={LinkSquare02Icon} strokeWidth={2} className="size-4" />
                    Full Tracking Page
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => {
                      setSelectedParcel(p);
                      setIsForceModalOpen(true);
                    }}
                  >
                    <HugeiconsIcon icon={Edit02Icon} strokeWidth={2} className="size-4" />
                    Force Status
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [],
  );

  const restrictionColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'category_name',
        header: 'Category',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">{row.original.category_name}</span>
        ),
      },
      {
        accessorKey: 'display_name',
        header: 'Display Name',
      },
      {
        accessorKey: 'is_permitted',
        header: 'Permitted?',
        cell: ({ row }) => (
          <Badge variant={row.original.is_permitted ? 'default' : 'destructive'}>
            {row.original.is_permitted ? 'PERMITTED' : 'PROHIBITED'}
          </Badge>
        ),
      },
      {
        accessorKey: 'requires_review',
        header: 'Requires Review?',
        cell: ({ row }) =>
          row.original.requires_review ? (
            <Badge variant="outline" className="text-amber-500 border-amber-500/30">
              Mandatory Inspection
            </Badge>
          ) : (
            <span className="text-muted-foreground text-xs">No</span>
          ),
      },
      {
        accessorKey: 'max_weight_kg',
        header: 'Max Weight (KG)',
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.max_weight_kg} kg</span>
        ),
      },
      {
        accessorKey: 'max_declared_value_inr',
        header: 'Max Value (₹)',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">
            ₹{row.original.max_declared_value_inr}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Action</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setInspectPolicy({ kind: 'restriction', data: row.original })}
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

  const serviceColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'service_type',
        header: 'Service Type',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">{row.original.service_type}</span>
        ),
      },
      {
        accessorKey: 'display_name',
        header: 'Name',
      },
      {
        accessorKey: 'base_multiplier',
        header: 'Base Multiplier',
        cell: ({ row }) => (
          <span className="font-semibold text-primary">
            {Number(row.original.base_multiplier).toFixed(2)}x
          </span>
        ),
      },
      {
        accessorKey: 'estimated_delivery_hours',
        header: 'Est. Delivery',
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.estimated_delivery_hours} hours
          </span>
        ),
      },
      {
        accessorKey: 'max_distance_km',
        header: 'Max Distance (KM)',
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.max_distance_km} km</span>
        ),
      },
      {
        accessorKey: 'is_enabled',
        header: 'Status',
        cell: ({ row }) => (
          <Badge variant={row.original.is_enabled ? 'default' : 'secondary'}>
            {row.original.is_enabled ? 'ENABLED' : 'DISABLED'}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Action</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setInspectPolicy({ kind: 'service', data: row.original })}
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

  return (
    <AdminDataView
      title="Parcel & Courier Management"
      subtitle="Authoritative parcel bookings, assignment dispatch, Dual OTP verification and restricted goods governance"
      onRefresh={() => void fetchData()}
      refreshLabel="Refresh"
      summary={<ParcelStatsCards stats={stats} totalCount={totalCount} />}
      activeTab={activeTab}
      onTabChange={(v) => setActiveTab(v as any)}
      tabs={[
        {
          value: 'parcels',
          label: 'All Parcel Bookings',
          count: totalCount,
          data: filteredParcels,
          columns: parcelColumns,
          loading,
          error,
          emptyMessage: 'No parcel bookings found matching criteria.',
          itemLabel: 'parcels',
          searchPlaceholder: 'Search tracking #, sender, recipient, or address...',
          searchValue: searchQuery,
          onSearchChange: setSearchQuery,
          searchPredicate: (p, q) =>
            (p.tracking_number || p.trackingNumber || p.id || '').toLowerCase().includes(q) ||
            (p.sender_name || p.senderName || '').toLowerCase().includes(q) ||
            (p.recipient_name || p.recipientName || '').toLowerCase().includes(q) ||
            (p.pickup_address || p.pickupAddress || '').toLowerCase().includes(q) ||
            (p.drop_address || p.dropAddress || '').toLowerCase().includes(q),
          filters: [
            {
              key: 'status',
              value: statusFilter,
              items: PARCEL_STATUS_ITEMS,
              onChange: (val) => setStatusFilter(val || 'ALL'),
              placeholder: 'All Statuses',
              widthClassName: 'w-full sm:w-[190px]',
            },
            {
              key: 'tier',
              value: tierFilter,
              items: PARCEL_TIER_ITEMS,
              onChange: (val) => setTierFilter(val || 'ALL'),
              placeholder: 'All Tiers',
              widthClassName: 'w-full sm:w-[150px]',
            },
          ],
        },
        {
          value: 'restrictions',
          label: 'Package Restrictions & Policies',
          count: restrictions.length,
          data: restrictions,
          columns: restrictionColumns,
          loading,
          error,
          emptyMessage: 'No package restriction policies configured.',
          itemLabel: 'policies',
          searchPlaceholder: 'Search category or display name...',
          searchPredicate: (r, q) =>
            (r.category_name || '').toLowerCase().includes(q) ||
            (r.display_name || '').toLowerCase().includes(q),
        },
        {
          value: 'services',
          label: 'Service Tiers & Multipliers',
          count: services.length,
          data: services,
          columns: serviceColumns,
          loading,
          error,
          emptyMessage: 'No parcel service tiers configured.',
          itemLabel: 'tiers',
          searchPlaceholder: 'Search service type or name...',
          searchPredicate: (s, q) =>
            (s.service_type || '').toLowerCase().includes(q) ||
            (s.display_name || '').toLowerCase().includes(q),
        },
      ]}
    >
      {/* Quick View Parcel Sheet */}
      <Sheet
        open={Boolean(quickViewParcel)}
        onOpenChange={(open) => !open && setQuickViewParcel(null)}
      >
        <SheetContent side="right" className="sm:max-w-lg overflow-y-auto">
          {quickViewParcel && (
            <>
              <SheetHeader>
                <SheetTitle>
                  Parcel #
                  {quickViewParcel.tracking_number ||
                    quickViewParcel.trackingNumber ||
                    quickViewParcel.id.slice(0, 8)}
                </SheetTitle>
                <SheetDescription>
                  Service: {quickViewParcel.service_type || quickViewParcel.serviceType} •{' '}
                  {quickViewParcel.package_category || quickViewParcel.packageCategory}
                </SheetDescription>
              </SheetHeader>

              <div className="px-6 space-y-5 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Delivery Status</span>
                  <StatusBadge status={quickViewParcel.status} />
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Sender</div>
                    <div className="font-medium mt-0.5">
                      {quickViewParcel.sender_name || quickViewParcel.senderName}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {quickViewParcel.pickup_address || quickViewParcel.pickupAddress}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Recipient</div>
                    <div className="font-medium mt-0.5">
                      {quickViewParcel.recipient_name || quickViewParcel.recipientName}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {quickViewParcel.drop_address || quickViewParcel.dropAddress}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Weight</div>
                    <div className="font-medium mt-0.5">
                      {quickViewParcel.estimated_weight_kg || quickViewParcel.weightKg} kg
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Total Fee</div>
                    <div className="font-bold mt-0.5">
                      ₹
                      {Number(
                        quickViewParcel.total_amount_inr || quickViewParcel.totalAmountInr || 0,
                      ).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Partner</div>
                    <div className="font-medium mt-0.5">
                      {quickViewParcel.partner_name || quickViewParcel.partner_id || 'Unassigned'}
                    </div>
                  </div>
                </div>
              </div>

              <SheetFooter className="flex-row gap-2 sm:justify-end border-t border-border mt-6 pt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedParcel(quickViewParcel);
                    setIsForceModalOpen(true);
                  }}
                >
                  Force Status
                </Button>
                <Button
                  nativeButton={false}
                  render={<Link href={`/admin/parcels/${quickViewParcel.id}`} />}
                >
                  Full Tracking Page
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Restriction / Service Tier Detail Sheet */}
      <Sheet open={Boolean(inspectPolicy)} onOpenChange={(open) => !open && setInspectPolicy(null)}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          {inspectPolicy?.kind === 'restriction' && (
            <>
              <SheetHeader>
                <SheetTitle>{inspectPolicy.data.display_name}</SheetTitle>
                <SheetDescription>Category: {inspectPolicy.data.category_name}</SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Permitted</div>
                    <div className="mt-1">
                      <Badge variant={inspectPolicy.data.is_permitted ? 'default' : 'destructive'}>
                        {inspectPolicy.data.is_permitted ? 'PERMITTED' : 'PROHIBITED'}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Review Required</div>
                    <div className="font-medium mt-1">
                      {inspectPolicy.data.requires_review ? 'Mandatory Inspection' : 'No'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Max Weight</div>
                    <div className="font-medium mt-0.5">{inspectPolicy.data.max_weight_kg} kg</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Max Declared Value</div>
                    <div className="font-semibold mt-0.5">
                      ₹{inspectPolicy.data.max_declared_value_inr}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {inspectPolicy?.kind === 'service' && (
            <>
              <SheetHeader>
                <SheetTitle>{inspectPolicy.data.display_name}</SheetTitle>
                <SheetDescription>Tier: {inspectPolicy.data.service_type}</SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Status</div>
                    <div className="mt-1">
                      <Badge variant={inspectPolicy.data.is_enabled ? 'default' : 'secondary'}>
                        {inspectPolicy.data.is_enabled ? 'ENABLED' : 'DISABLED'}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Base Multiplier</div>
                    <div className="font-semibold text-primary mt-1">
                      {Number(inspectPolicy.data.base_multiplier).toFixed(2)}x
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Est. Delivery</div>
                    <div className="font-medium mt-0.5">
                      {inspectPolicy.data.estimated_delivery_hours} hours
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Max Distance</div>
                    <div className="font-medium mt-0.5">
                      {inspectPolicy.data.max_distance_km} km
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <ParcelModals
        selectedParcel={selectedParcel}
        onCloseDetails={() => setSelectedParcel(null)}
        isForceModalOpen={isForceModalOpen}
        onCloseForce={() => {
          setIsForceModalOpen(false);
          setSelectedParcel(null);
        }}
        forceTargetStatus={forceTargetStatus}
        setForceTargetStatus={setForceTargetStatus}
        forceReason={forceReason}
        setForceReason={setForceReason}
        submittingForce={submittingForce}
        setSubmittingForce={setSubmittingForce}
        onRefresh={() => void fetchData()}
      />
    </AdminDataView>
  );
}
