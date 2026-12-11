'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Selection } from '@heroui/react';
import { Button, Chip, Tabs } from '@heroui/react';
import { AdminDataTable, appToast, type AdminDataTableColumn } from '@org/ui-web';
import type { AdminPartnerRow } from '../../../lib/admin-types';
import { adminApi } from '../../../lib/auth';

function statusColor(status: string): 'success' | 'warning' | 'danger' | 'default' {
  if (status === 'approved') return 'success';
  if (status === 'suspended' || status === 'rejected') return 'danger';
  if (status === 'pending' || status === 'under_review') return 'warning';
  return 'default';
}

export function AdminPartnersClient({
  initialPartners,
}: {
  initialPartners: AdminPartnerRow[] | null;
}) {
  const [partners, setPartners] = useState<AdminPartnerRow[] | null>(initialPartners);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<Selection>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPartners = useCallback(async () => {
    const data = await adminApi.get<AdminPartnerRow[]>('/admin/partners');
    setPartners(data);
  }, []);

  useEffect(() => {
    if (initialPartners !== null) {
      setPartners(initialPartners);
      return;
    }
    void loadPartners().catch(() => {
      setPartners([]);
    });
  }, [initialPartners, loadPartners]);

  const filtered = useMemo(() => {
    if (!partners) return null;
    const term = search.trim().toLowerCase();
    return partners.filter((p) => {
      const matchesStatus = filter === 'all' || p.verificationStatus === filter;
      if (!matchesStatus) return false;
      if (!term) return true;
      return [p.fullName, p.city, p.verificationStatus, p.status]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [partners, filter, search]);

  const handleVerifyPartner = useCallback(
    async (partnerId: string, status: 'approved' | 'rejected' | 'suspended') => {
      setBusyId(partnerId);
      try {
        await adminApi.patch(`/admin/partners/${partnerId}/verify`, { status });
        appToast.success('Partner updated', `Status changed to ${status}.`);
        await loadPartners();
      } catch (err) {
        appToast.danger(
          'Update failed',
          err instanceof Error ? err.message : 'Unable to verify partner.',
        );
      } finally {
        setBusyId(null);
      }
    },
    [loadPartners],
  );

  const handleBulkVerify = useCallback(
    async (
      keys: Selection,
      status: 'approved' | 'rejected' | 'suspended',
      clearSelection: () => void,
    ) => {
      if (!filtered) return;
      const targetIds =
        keys === 'all' ? filtered.map((p) => p.id) : Array.from(keys).map((k) => String(k));
      if (targetIds.length === 0) return;

      const results = await Promise.allSettled(
        targetIds.map((id) => adminApi.patch(`/admin/partners/${id}/verify`, { status })),
      );
      const succeeded = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;
      clearSelection();
      if (failed === 0) {
        appToast.success('Partners updated', `Marked ${succeeded} partner(s) as ${status}.`);
      } else if (succeeded > 0) {
        appToast.danger(
          'Partial update',
          `Updated ${succeeded} partner(s), but ${failed} failed.`,
        );
      } else {
        appToast.danger('Update failed', 'Unable to update the selected partners.');
      }
      await loadPartners();
    },
    [filtered, loadPartners],
  );

  const columns: AdminDataTableColumn<AdminPartnerRow>[] = useMemo(
    () => [
      {
        id: 'fullName',
        header: 'Partner',
        allowsSorting: true,
        sortValue: (p) => p.fullName.toLowerCase(),
        cell: (p) => (
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">{p.fullName}</span>
            <span className="text-xs text-muted">{p.city}</span>
          </div>
        ),
      },
      {
        id: 'verificationStatus',
        header: 'Verification',
        allowsSorting: true,
        sortValue: (p) => p.verificationStatus,
        cell: (p) => (
          <Chip size="sm" variant="soft" color={statusColor(p.verificationStatus)}>
            <Chip.Label className="capitalize">
              {p.verificationStatus.replace(/_/g, ' ')}
            </Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'status',
        header: 'Account',
        allowsSorting: true,
        sortValue: (p) => p.status,
        cell: (p) => (
          <Chip size="sm" variant="soft" color="default">
            <Chip.Label className="capitalize">{p.status}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'end',
        cell: (p) => (
          <div className="flex flex-wrap justify-end gap-1.5">
            <Button
              size="sm"
              variant="primary"
              isDisabled={busyId === p.id || p.verificationStatus === 'approved'}
              onPress={() => handleVerifyPartner(p.id, 'approved')}
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              isDisabled={busyId === p.id || p.verificationStatus === 'rejected'}
              onPress={() => handleVerifyPartner(p.id, 'rejected')}
            >
              Reject
            </Button>
            <Button
              size="sm"
              variant="danger-soft"
              isDisabled={busyId === p.id || p.verificationStatus === 'suspended'}
              onPress={() => handleVerifyPartner(p.id, 'suspended')}
            >
              Suspend
            </Button>
          </div>
        ),
      },
    ],
    [busyId, handleVerifyPartner],
  );

  return (
    <AdminDataTable
      title="Mobility Partner Verification"
      description="Approving unlocks partner service capabilities and verified vehicles for dispatch."
      items={filtered}
      getRowKey={(p) => p.id}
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
      initialSortDescriptor={{ column: 'fullName', direction: 'ascending' }}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search driver name or city..."
      emptyIcon="partners"
      emptyTitle="No mobility partners in this view"
      emptyDescription="Drivers and fleet partners appear here once profiles are created."
      filterBar={
        <Tabs
          selectedKey={filter}
          onSelectionChange={(key) => setFilter(String(key))}
          aria-label="Filter mobility partners by verification status"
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
