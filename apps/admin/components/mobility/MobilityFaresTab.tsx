'use client';

import { AdminDataTable } from '@/components/common/AdminDataView';
import {
  Badge,
  Button,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@allgo/ui';
import { ViewIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState } from 'react';

interface MobilityFaresTabProps {
  faresData: {
    rideFares: any[];
    parcelFares: any[];
  };
}

export function MobilityFaresTab({ faresData }: MobilityFaresTabProps) {
  const [selectedFare, setSelectedFare] = useState<{ kind: 'ride' | 'parcel'; data: any } | null>(
    null,
  );

  const rideColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'vehicle_category',
        header: 'Category',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">{row.original.vehicle_category}</span>
        ),
      },
      {
        accessorKey: 'base_fare_inr',
        header: 'Base Fare',
        cell: ({ row }) => `₹${Number(row.original.base_fare_inr || 0).toFixed(2)}`,
      },
      {
        accessorKey: 'base_distance_km',
        header: 'Base Distance',
        cell: ({ row }) => `${Number(row.original.base_distance_km || 0).toFixed(1)} km`,
      },
      {
        accessorKey: 'per_km_rate_inr',
        header: 'Per KM Rate',
        cell: ({ row }) => `₹${Number(row.original.per_km_rate_inr || 0).toFixed(2)}/km`,
      },
      {
        accessorKey: 'per_minute_rate_inr',
        header: 'Per Minute',
        cell: ({ row }) => `₹${Number(row.original.per_minute_rate_inr || 0).toFixed(2)}/min`,
      },
      {
        accessorKey: 'minimum_fare_inr',
        header: 'Minimum Fare',
        cell: ({ row }) => `₹${Number(row.original.minimum_fare_inr || 0).toFixed(2)}`,
      },
      {
        accessorKey: 'cancellation_fee_inr',
        header: 'Cancel Fee',
        cell: ({ row }) => (
          <span className="text-destructive">
            ₹{Number(row.original.cancellation_fee_inr || 0).toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'commission_rate_percentage',
        header: 'Commission',
        cell: ({ row }) => (
          <span className="font-semibold text-primary">
            {row.original.commission_rate_percentage || 20}%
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
              onClick={() => setSelectedFare({ kind: 'ride', data: row.original })}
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

  const parcelColumns = useMemo<ColumnDef<any>[]>(
    () => [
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
        accessorKey: 'base_fare_inr',
        header: 'Base Fare',
        cell: ({ row }) => `₹${Number(row.original.base_fare_inr || 0).toFixed(2)}`,
      },
      {
        accessorKey: 'base_distance_km',
        header: 'Base Distance',
        cell: ({ row }) => `${Number(row.original.base_distance_km || 0).toFixed(1)} km`,
      },
      {
        accessorKey: 'per_km_rate_inr',
        header: 'Per KM Rate',
        cell: ({ row }) => `₹${Number(row.original.per_km_rate_inr || 0).toFixed(2)}/km`,
      },
      {
        accessorKey: 'per_kg_rate_inr',
        header: 'Per KG Rate',
        cell: ({ row }) => `₹${Number(row.original.per_kg_rate_inr || 0).toFixed(2)}/kg`,
      },
      {
        accessorKey: 'max_weight_kg',
        header: 'Max Weight',
        cell: ({ row }) => `${Number(row.original.max_weight_kg || 10).toFixed(1)} kg`,
      },
      {
        accessorKey: 'commission_rate_percentage',
        header: 'Commission',
        cell: ({ row }) => (
          <span className="font-semibold text-primary">
            {row.original.commission_rate_percentage || 15}%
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
              onClick={() => setSelectedFare({ kind: 'parcel', data: row.original })}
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
    <div className="space-y-8">
      <div className="space-y-3">
        <div>
          <h3 className="text-lg font-semibold text-foreground">
            Ride Fare Configurations (Per Vehicle Category)
          </h3>
          <p className="text-sm text-muted-foreground">
            Active base rate, per-km distance fee, per-minute time fee, and platform commission.
          </p>
        </div>
        <AdminDataTable
          data={faresData.rideFares}
          columns={rideColumns}
          emptyMessage="No ride fare slabs configured."
          itemLabel="ride fare slabs"
          searchPlaceholder="Search vehicle category..."
          searchPredicate={(f, q) => (f.vehicle_category || '').toLowerCase().includes(q)}
          defaultPageSize={10}
        />
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-lg font-semibold text-foreground">
            Parcel Courier Fare Configurations
          </h3>
          <p className="text-sm text-muted-foreground">
            Pricing slabs per package category and per-kg weight tiers.
          </p>
        </div>
        <AdminDataTable
          data={faresData.parcelFares}
          columns={parcelColumns}
          emptyMessage="No parcel fare slabs configured."
          itemLabel="parcel fare slabs"
          searchPlaceholder="Search package category..."
          searchPredicate={(pf, q) => (pf.package_category || '').toLowerCase().includes(q)}
          defaultPageSize={10}
        />
      </div>

      <Sheet open={Boolean(selectedFare)} onOpenChange={(open) => !open && setSelectedFare(null)}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          {selectedFare && (
            <>
              <SheetHeader>
                <SheetTitle>
                  {selectedFare.kind === 'ride'
                    ? `Ride Fare: ${selectedFare.data.vehicle_category}`
                    : `Parcel Fare: ${selectedFare.data.package_category}`}
                </SheetTitle>
                <SheetDescription>
                  Slab ID: <span className="font-mono">{selectedFare.data.id}</span>
                </SheetDescription>
              </SheetHeader>

              <div className="px-6 space-y-4 text-sm">
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Base Fare</div>
                    <div className="font-semibold text-foreground mt-0.5">
                      ₹{Number(selectedFare.data.base_fare_inr || 0).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Base Distance</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {Number(selectedFare.data.base_distance_km || 0).toFixed(1)} km
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Per KM Rate</div>
                    <div className="font-medium text-foreground mt-0.5">
                      ₹{Number(selectedFare.data.per_km_rate_inr || 0).toFixed(2)}/km
                    </div>
                  </div>
                  {selectedFare.kind === 'ride' ? (
                    <>
                      <div>
                        <div className="text-xs text-muted-foreground">Per Minute Rate</div>
                        <div className="font-medium text-foreground mt-0.5">
                          ₹{Number(selectedFare.data.per_minute_rate_inr || 0).toFixed(2)}/min
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Minimum Fare</div>
                        <div className="font-semibold text-foreground mt-0.5">
                          ₹{Number(selectedFare.data.minimum_fare_inr || 0).toFixed(2)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Cancellation Fee</div>
                        <div className="font-semibold text-destructive mt-0.5">
                          ₹{Number(selectedFare.data.cancellation_fee_inr || 0).toFixed(2)}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <div className="text-xs text-muted-foreground">Per KG Rate</div>
                        <div className="font-medium text-foreground mt-0.5">
                          ₹{Number(selectedFare.data.per_kg_rate_inr || 0).toFixed(2)}/kg
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Max Weight</div>
                        <div className="font-medium text-foreground mt-0.5">
                          {Number(selectedFare.data.max_weight_kg || 10).toFixed(1)} kg
                        </div>
                      </div>
                    </>
                  )}
                  <div>
                    <div className="text-xs text-muted-foreground">Platform Commission</div>
                    <div className="font-semibold text-primary mt-0.5">
                      {selectedFare.data.commission_rate_percentage ||
                        (selectedFare.kind === 'ride' ? 20 : 15)}
                      %
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
