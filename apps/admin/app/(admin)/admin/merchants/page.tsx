'use client';

import { AdminDataView } from '@/components/common/AdminDataView';
import { adminApi } from '@/lib/api-client';
import { Button, StatusBadge } from '@allgo/ui';
import { CancelCircleIcon, CheckmarkCircle01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

const MERCHANT_STATUS_ITEMS = {
  ALL: 'All Statuses',
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED (Pending Review)',
  ACTIVE: 'ACTIVE (Approved)',
  SUSPENDED: 'SUSPENDED',
  REJECTED: 'REJECTED',
};

export default function MerchantsListPage() {
  const [merchants, setMerchants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const fetchMerchants = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await adminApi.getMerchants(filterStatus || undefined);
      setMerchants((data as any).merchants || (Array.isArray(data) ? data : []));
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch merchants');
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => {
    void fetchMerchants();
  }, [fetchMerchants]);

  const columns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'business_name',
        header: 'Business & Outlet',
        cell: ({ row }) => {
          const m = row.original;
          return (
            <div>
              <div className="font-semibold text-foreground">{m.business_name}</div>
              <div className="text-xs text-muted-foreground">
                {m.outlet_name || 'No Outlet Defined'} • {m.postal_code || 'N/A'}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'vertical_type',
        header: 'Category',
        cell: ({ row }) => (
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-muted text-foreground">
            {row.original.vertical_type || 'RESTAURANT'}
          </span>
        ),
      },
      {
        id: 'compliance',
        header: 'Compliance',
        cell: ({ row }) => {
          const m = row.original;
          return (
            <div>
              <div className="text-xs">
                {m.fssai_license_number ? (
                  <span className="text-primary font-medium flex items-center gap-1">
                    <HugeiconsIcon
                      icon={CheckmarkCircle01Icon}
                      strokeWidth={2}
                      className="size-3.5"
                    />
                    <span>FSSAI: {m.fssai_license_number}</span>
                  </span>
                ) : (
                  <span className="text-destructive font-medium flex items-center gap-1">
                    <HugeiconsIcon icon={CancelCircleIcon} strokeWidth={2} className="size-3.5" />
                    <span>No FSSAI</span>
                  </span>
                )}
              </div>
              <div className="text-xs text-muted-foreground">GST: {m.gstin || 'Unregistered'}</div>
            </div>
          );
        },
      },
      {
        accessorKey: 'contact_name',
        header: 'Owner Contact',
        cell: ({ row }) => {
          const m = row.original;
          return (
            <div>
              <div className="font-medium text-foreground">
                {m.contact_name || 'Authorized Signatory'}
              </div>
              <div className="text-xs text-muted-foreground">{m.phone}</div>
            </div>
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
        cell: ({ row }) => (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href={`/admin/merchants/${row.original.id}`} />}
            >
              Review & Manage
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <AdminDataView
      title="Merchant Partners Management"
      subtitle="Review onboarding requests, manage outlets, verify FSSAI compliance, and approve documents."
      onRefresh={() => void fetchMerchants()}
      refreshLabel="Refresh Merchants"
      data={merchants}
      columns={columns}
      loading={loading}
      error={error}
      emptyMessage="No merchant applications found."
      itemLabel="merchants"
      searchPlaceholder="Search by business name, outlet, or phone..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPredicate={(m, q) =>
        (m.business_name || '').toLowerCase().includes(q) ||
        (m.outlet_name || '').toLowerCase().includes(q) ||
        (m.phone || '').toLowerCase().includes(q)
      }
      filters={[
        {
          key: 'status',
          value: filterStatus || 'ALL',
          items: MERCHANT_STATUS_ITEMS,
          onChange: (val) => setFilterStatus(val === 'ALL' ? '' : val),
          placeholder: 'All Statuses',
          widthClassName: 'w-full sm:w-[210px]',
        },
      ]}
    />
  );
}
