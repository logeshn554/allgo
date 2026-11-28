'use client';

import { AdminDataView } from '@/components/common/AdminDataView';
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
import { MoreVerticalIcon, UserCheck01Icon, ViewIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

const PARTNER_TABS = [
  { label: 'Pending Verification', value: 'SUBMITTED' },
  { label: 'Active Fleets', value: 'ACTIVE' },
  { label: 'Draft Applications', value: 'DRAFT' },
  { label: 'Suspended Partners', value: 'SUSPENDED' },
];

const VEHICLE_FILTER_ITEMS = {
  ALL: 'All Vehicle Types',
  MOTORCYCLE: 'Motorcycle',
  SCOOTER: 'Scooter',
  BICYCLE: 'Bicycle',
  CAR: 'Car',
  VAN: 'Van / Mini Truck',
};

export default function PartnersListPage() {
  const [partners, setPartners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState('SUBMITTED');
  const [vehicleFilter, setVehicleFilter] = useState('ALL');
  const [selectedPartner, setSelectedPartner] = useState<any | null>(null);

  const fetchPartners = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await adminApi.getPartners(filterStatus || undefined);
      setPartners(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch partner applications');
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => {
    void fetchPartners();
  }, [fetchPartners]);

  const filteredPartners = useMemo(() => {
    if (vehicleFilter === 'ALL') return partners;
    return partners.filter(
      (p) => (p.vehicle?.vehicle_type || 'MOTORCYCLE').toUpperCase() === vehicleFilter,
    );
  }, [partners, vehicleFilter]);

  const columns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'full_name',
        header: 'Partner ID / User',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div>
              <div className="font-semibold text-foreground">
                {p.full_name || 'Delivery Partner'}
              </div>
              <div className="text-xs text-muted-foreground">{p.phone || p.id}</div>
            </div>
          );
        },
      },
      {
        id: 'vehicle',
        header: 'Vehicle Type & Plate',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div>
              <div className="font-medium text-foreground">
                {p.vehicle?.vehicle_type || 'MOTORCYCLE'}
              </div>
              <div className="text-xs text-muted-foreground">
                {p.vehicle?.registration_number || 'TN 01 AB 1234'}
              </div>
            </div>
          );
        },
      },
      {
        id: 'bank',
        header: 'Bank Status',
        cell: () => (
          <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs">
            Encrypted (AES-256)
          </Badge>
        ),
      },
      {
        accessorKey: 'status',
        header: 'KYC Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'created_at',
        header: 'Submitted Date',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs">
            {row.original.created_at
              ? new Date(row.original.created_at).toLocaleDateString()
              : 'Recent'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Action</div>,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setSelectedPartner(p)}
              >
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
                <span>View</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                  <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-4" />
                  <span className="sr-only">Partner actions</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setSelectedPartner(p)}>
                    <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-4" />
                    Quick View Summary
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem render={<Link href={`/admin/partners/${p.id}`} />}>
                    <HugeiconsIcon icon={UserCheck01Icon} strokeWidth={2} className="size-4" />
                    Inspect Full Dossier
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

  return (
    <AdminDataView
      title="Delivery Partner Fleet Approvals"
      subtitle="Review background verification, driving licenses, vehicle RCs, and onboard delivery riders."
      onRefresh={() => void fetchPartners()}
      refreshLabel="Refresh Applications"
      activeTab={filterStatus}
      onTabChange={setFilterStatus}
      tabs={PARTNER_TABS.map((t) => ({
        value: t.value,
        label: t.label,
        count: filterStatus === t.value && !loading ? filteredPartners.length : undefined,
        data: filteredPartners,
        columns,
        loading,
        error,
        emptyMessage: `No partner onboarding applications found for status: ${filterStatus}`,
        itemLabel: 'partners',
        searchPlaceholder: 'Search by partner name, phone, or vehicle plate...',
        searchPredicate: (p, q) =>
          (p.full_name || '').toLowerCase().includes(q) ||
          (p.phone || '').toLowerCase().includes(q) ||
          (p.vehicle?.registration_number || '').toLowerCase().includes(q),
        filters: [
          {
            key: 'vehicle',
            value: vehicleFilter,
            items: VEHICLE_FILTER_ITEMS,
            onChange: (val) => setVehicleFilter(val || 'ALL'),
            placeholder: 'All Vehicle Types',
            widthClassName: 'w-full sm:w-[190px]',
          },
        ],
      }))}
    >
      <Sheet
        open={Boolean(selectedPartner)}
        onOpenChange={(open) => !open && setSelectedPartner(null)}
      >
        <SheetContent side="right" className="sm:max-w-lg overflow-y-auto">
          {selectedPartner && (
            <>
              <SheetHeader>
                <SheetTitle>{selectedPartner.full_name || 'Delivery Partner'}</SheetTitle>
                <SheetDescription>
                  Partner ID: <span className="font-mono">{selectedPartner.id}</span>
                </SheetDescription>
              </SheetHeader>

              <div className="px-6 space-y-5 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">KYC Verification Status</span>
                  <StatusBadge status={selectedPartner.status} />
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Phone Number</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {selectedPartner.phone || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Email</div>
                    <div className="font-medium text-foreground mt-0.5 truncate">
                      {selectedPartner.email || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Vehicle Type</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {selectedPartner.vehicle?.vehicle_type || 'MOTORCYCLE'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Registration Plate</div>
                    <div className="font-mono font-medium text-foreground mt-0.5">
                      {selectedPartner.vehicle?.registration_number || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Bank Account</div>
                    <div className="mt-1">
                      <Badge
                        variant="outline"
                        className="bg-primary/10 text-primary border-primary/20 text-xs"
                      >
                        Encrypted (AES-256)
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Submitted Date</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {selectedPartner.created_at
                        ? new Date(selectedPartner.created_at).toLocaleString()
                        : 'Recent'}
                    </div>
                  </div>
                </div>
              </div>

              <SheetFooter className="border-t border-border mt-6 pt-4">
                <Button
                  nativeButton={false}
                  render={<Link href={`/admin/partners/${selectedPartner.id}`} />}
                >
                  Open Full KYC Dossier
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </AdminDataView>
  );
}
