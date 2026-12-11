'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Selection } from '@heroui/react';
import { Button, Chip, Tabs } from '@heroui/react';
import { AdminDataTable, appToast, type AdminDataTableColumn } from '@org/ui-web';
import type { AdminMerchantRow } from '../../../lib/admin-types';
import { adminApi } from '../../../lib/auth';

function statusColor(status: string): 'success' | 'warning' | 'danger' | 'default' {
  if (status === 'approved') return 'success';
  if (status === 'suspended' || status === 'rejected') return 'danger';
  if (status === 'pending' || status === 'under_review') return 'warning';
  return 'default';
}

export function AdminMerchantsClient({
  initialMerchants,
}: {
  initialMerchants: AdminMerchantRow[] | null;
}) {
  const [merchants, setMerchants] = useState<AdminMerchantRow[] | null>(initialMerchants);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<Selection>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadMerchants = useCallback(async () => {
    const data = await adminApi.get<AdminMerchantRow[]>('/admin/merchants');
    setMerchants(data);
  }, []);

  useEffect(() => {
    if (initialMerchants !== null) {
      setMerchants(initialMerchants);
      return;
    }
    void loadMerchants().catch(() => {
      setMerchants([]);
    });
  }, [initialMerchants, loadMerchants]);

  const filtered = useMemo(() => {
    if (!merchants) return null;
    const term = search.trim().toLowerCase();
    return merchants.filter((m) => {
      const matchesStatus = filter === 'all' || m.verificationStatus === filter;
      if (!matchesStatus) return false;
      if (!term) return true;
      return [m.businessName, m.businessType, m.verificationStatus, m.status]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [merchants, filter, search]);

  const handleVerifyMerchant = useCallback(
    async (merchantId: string, status: 'approved' | 'rejected' | 'suspended') => {
      setBusyId(merchantId);
      try {
        await adminApi.patch(`/admin/merchants/${merchantId}/verify`, { status });
        appToast.success('Merchant updated', `Status changed to ${status}.`);
        await loadMerchants();
      } catch (err) {
        appToast.danger(
          'Update failed',
          err instanceof Error ? err.message : 'Unable to verify merchant.',
        );
      } finally {
        setBusyId(null);
      }
    },
    [loadMerchants],
  );

  const handleBulkVerify = useCallback(
    async (
      keys: Selection,
      status: 'approved' | 'rejected' | 'suspended',
      clearSelection: () => void,
    ) => {
      if (!filtered) return;
      const targetIds =
        keys === 'all' ? filtered.map((m) => m.id) : Array.from(keys).map((k) => String(k));
      if (targetIds.length === 0) return;

      const results = await Promise.allSettled(
        targetIds.map((id) => adminApi.patch(`/admin/merchants/${id}/verify`, { status })),
      );
      const succeeded = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;
      clearSelection();
      if (failed === 0) {
        appToast.success('Merchants updated', `Marked ${succeeded} merchant(s) as ${status}.`);
      } else if (succeeded > 0) {
        appToast.danger(
          'Partial update',
          `Updated ${succeeded} merchant(s), but ${failed} failed.`,
        );
      } else {
        appToast.danger('Update failed', 'Unable to update the selected merchants.');
      }
      await loadMerchants();
    },
    [filtered, loadMerchants],
  );

  const columns: AdminDataTableColumn<AdminMerchantRow>[] = useMemo(
    () => [
      {
        id: 'businessName',
        header: 'Business Name',
        allowsSorting: true,
        sortValue: (m) => m.businessName.toLowerCase(),
        cell: (m) => (
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">{m.businessName}</span>
            <span className="text-xs text-muted capitalize">
              {m.businessType.replace(/_/g, ' ')}
            </span>
          </div>
        ),
      },
      {
        id: 'verificationStatus',
        header: 'Verification',
        allowsSorting: true,
        sortValue: (m) => m.verificationStatus,
        cell: (m) => (
          <Chip size="sm" variant="soft" color={statusColor(m.verificationStatus)}>
            <Chip.Label className="capitalize">
              {m.verificationStatus.replace(/_/g, ' ')}
            </Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'status',
        header: 'Account',
        allowsSorting: true,
        sortValue: (m) => m.status,
        cell: (m) => (
          <Chip size="sm" variant="soft" color="default">
            <Chip.Label className="capitalize">{m.status}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'end',
        cell: (m) => (
          <div className="flex flex-wrap justify-end gap-1.5">
            <Button
              size="sm"
              variant="primary"
              isDisabled={busyId === m.id || m.verificationStatus === 'approved'}
              onPress={() => handleVerifyMerchant(m.id, 'approved')}
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              isDisabled={busyId === m.id || m.verificationStatus === 'rejected'}
              onPress={() => handleVerifyMerchant(m.id, 'rejected')}
            >
              Reject
            </Button>
            <Button
              size="sm"
              variant="danger-soft"
              isDisabled={busyId === m.id || m.verificationStatus === 'suspended'}
              onPress={() => handleVerifyMerchant(m.id, 'suspended')}
            >
              Suspend
            </Button>
          </div>
        ),
      },
    ],
    [busyId, handleVerifyMerchant],
  );

  return (
    <AdminDataTable
      title="Merchants & Home Chefs Verification"
      description="Approving makes merchant stores discoverable on the customer marketplace."
      items={filtered}
      getRowKey={(m) => m.id}
      columns={columns}
      selectionMode="multiple"
      selectedKeys={selectedKeys}
      onSelectionChange={setSelectedKeys}
      renderBulkActions={(keys, clearSelection) => (
        <>
          <Button
            size="sm"
            variant="primary"
            onPress={() => void handleBulkVerify(keys, 'approved', clearSelection)}
          >
            Approve Selected
          </Button>
          <Button
            size="sm"
            variant="danger-soft"
            onPress={() => void handleBulkVerify(keys, 'suspended', clearSelection)}
          >
            Suspend Selected
          </Button>
        </>
      )}
      initialSortDescriptor={{ column: 'businessName', direction: 'ascending' }}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search business or type..."
      emptyIcon="merchants"
      emptyTitle="No merchants in this view"
      emptyDescription="Merchant applications will appear here as partners onboard."
      filterBar={
        <Tabs
          selectedKey={filter}
          onSelectionChange={(key) => setFilter(String(key))}
          aria-label="Filter merchants by verification status"
        >
          <Tabs.ListContainer>
            <Tabs.List>
              <Tabs.Tab id="all">
                All
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="pending">
                Pending
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="approved">
                Approved
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="rejected">
                Rejected
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="suspended">
                Suspended
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      }
    />
  );
}
