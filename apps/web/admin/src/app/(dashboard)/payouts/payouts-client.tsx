'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Chip, Tabs } from '@heroui/react';
import { AdminDataTable, appToast, type AdminDataTableColumn } from '@org/ui-web';
import type { AdminPayoutRow } from '../../../lib/admin-types';
import { adminApi } from '../../../lib/auth';

function payoutStatusColor(
  status: string,
): 'success' | 'warning' | 'danger' | 'accent' | 'default' {
  if (status === 'paid') return 'success';
  if (status === 'failed') return 'danger';
  if (status === 'processing') return 'accent';
  if (status === 'pending') return 'warning';
  return 'default';
}

export function AdminPayoutsClient({
  initialPayouts,
}: {
  initialPayouts: AdminPayoutRow[] | null;
}) {
  const [payouts, setPayouts] = useState<AdminPayoutRow[] | null>(initialPayouts);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPayouts = useCallback(async () => {
    const data = await adminApi.get<AdminPayoutRow[]>('/admin/payouts?limit=100');
    setPayouts(data);
  }, []);

  useEffect(() => {
    if (initialPayouts !== null) {
      setPayouts(initialPayouts);
      return;
    }
    void loadPayouts().catch(() => {
      setPayouts([]);
    });
  }, [initialPayouts, loadPayouts]);

  const handleProcessPayout = useCallback(
    async (payoutId: string, status: 'processing' | 'paid' | 'failed') => {
      setBusyId(payoutId);
      try {
        await adminApi.patch(`/admin/payouts/${payoutId}`, { status });
        appToast.success('Payout updated', `Payout marked as ${status}.`);
        await loadPayouts();
      } catch (err) {
        appToast.danger(
          'Payout update failed',
          err instanceof Error ? err.message : 'Unable to update payout status.',
        );
      } finally {
        setBusyId(null);
      }
    },
    [loadPayouts],
  );

  const filtered = useMemo(() => {
    if (!payouts) return null;
    const term = search.trim().toLowerCase();
    return payouts.filter((p) => {
      if (filter !== 'all' && p.status !== filter) return false;
      if (!term) return true;
      return [p.id, p.partnerId, p.status, p.referenceNumber ?? '', p.amount]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [payouts, filter, search]);

  const columns: AdminDataTableColumn<AdminPayoutRow>[] = useMemo(
    () => [
      {
        id: 'partnerId',
        header: 'Partner ID',
        allowsSorting: true,
        sortValue: (p) => p.partnerId,
        cell: (p) => (
          <div className="flex flex-col">
            <span className="font-mono text-xs font-medium text-foreground">{p.partnerId}</span>
            <span className="font-mono text-[11px] text-muted">{p.id.slice(0, 8)}</span>
          </div>
        ),
      },
      {
        id: 'amount',
        header: 'Amount',
        allowsSorting: true,
        sortValue: (p) => Number(p.amount) || 0,
        cell: (p) => (
          <span className="text-sm font-semibold text-foreground">
            {p.currency} {Number(p.amount).toFixed(2)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        allowsSorting: true,
        sortValue: (p) => p.status,
        cell: (p) => (
          <Chip size="sm" variant="soft" color={payoutStatusColor(p.status)}>
            <Chip.Label className="capitalize">{p.status}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'referenceNumber',
        header: 'Reference',
        cell: (p) => (
          <span className="font-mono text-xs text-muted">{p.referenceNumber || '—'}</span>
        ),
      },
      {
        id: 'createdAt',
        header: 'Requested',
        allowsSorting: true,
        sortValue: (p) => new Date(p.createdAt).getTime(),
        cell: (p) => (
          <span className="text-xs text-muted">{new Date(p.createdAt).toLocaleString()}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: (p) => {
          const isTerminal = p.status === 'paid' || p.status === 'failed';
          return (
            <div className="flex flex-wrap gap-1.5">
              {p.status === 'pending' && (
                <Button
                  size="sm"
                  variant="outline"
                  isDisabled={busyId === p.id}
                  onPress={() => void handleProcessPayout(p.id, 'processing')}
                >
                  Process
                </Button>
              )}
              <Button
                size="sm"
                variant="primary"
                isDisabled={busyId === p.id || isTerminal}
                onPress={() => void handleProcessPayout(p.id, 'paid')}
              >
                Mark Paid
              </Button>
              <Button
                size="sm"
                variant="danger-soft"
                isDisabled={busyId === p.id || isTerminal}
                onPress={() => void handleProcessPayout(p.id, 'failed')}
              >
                Fail
              </Button>
            </div>
          );
        },
      },
    ],
    [busyId, handleProcessPayout],
  );

  return (
    <AdminDataTable
      title="Partner Payouts Queue"
      description="Process mobility partner withdrawal requests. Paid and failed payouts are terminal."
      items={filtered}
      getRowKey={(p) => p.id}
      columns={columns}
      initialSortDescriptor={{ column: 'createdAt', direction: 'descending' }}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search partner ID, reference, or status..."
      emptyIcon="verified"
      emptyTitle="No payouts in this view"
      emptyDescription="Partner withdrawal requests will appear here once submitted."
      filterBar={
        <Tabs
          selectedKey={filter}
          onSelectionChange={(key) => setFilter(String(key))}
          aria-label="Filter payouts by status"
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
              <Tabs.Tab id="processing">
                Processing
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="paid">
                Paid
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="failed">
                Failed
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      }
    />
  );
}
