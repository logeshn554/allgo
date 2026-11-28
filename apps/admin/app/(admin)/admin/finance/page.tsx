'use client';

import { AdminDataView } from '@/components/common/AdminDataView';
import { FinanceOverviewTab } from '@/components/finance/FinanceOverviewTab';
import { FinanceRefundsTab } from '@/components/finance/FinanceRefundsTab';
import { FinanceSettlementsTab } from '@/components/finance/FinanceSettlementsTab';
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
} from '@allgo/ui';
import { CheckmarkCircle02Icon, MoreVerticalIcon, ViewIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

const LEDGER_DIRECTION_ITEMS = {
  ALL: 'All Directions',
  DEBIT: 'Debit Only',
  CREDIT: 'Credit Only',
};

const PAYOUT_STATUS_ITEMS = {
  ALL: 'All Statuses',
  SCHEDULED: 'Scheduled',
  PROCESSING: 'Processing',
  SUCCESS: 'Success',
  FAILED: 'Failed',
};

export default function FinanceDashboardPage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
  const [pendingCod, setPendingCod] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);

  const [activeTab, setActiveTab] = useState<
    'overview' | 'ledger' | 'settlements' | 'cod' | 'payouts' | 'payments'
  >('overview');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Filters
  const [ledgerDirectionFilter, setLedgerDirectionFilter] = useState('ALL');
  const [payoutStatusFilter, setPayoutStatusFilter] = useState('ALL');

  // Detail Sheet
  const [inspectRecord, setInspectRecord] = useState<{
    kind: 'ledger' | 'cod' | 'payout';
    data: any;
  } | null>(null);

  // Settlement Form State
  const [partnerIdInput, setPartnerIdInput] = useState('');
  const [merchantIdInput, setMerchantIdInput] = useState('');
  const [settlementResult, setSettlementResult] = useState<any>(null);

  // Refund Form State
  const [refundPaymentId, setRefundPaymentId] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundDestination, setRefundDestination] = useState<'WALLET' | 'ORIGINAL_METHOD'>(
    'WALLET',
  );
  const [refundReason, setRefundReason] = useState('');

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, ledger, cod, pouts, pmts, rfnds] = await Promise.all([
        adminApi.getFinanceDashboard().catch(() => null),
        adminApi.getLedgerEntries().catch(() => []),
        adminApi.getPendingCod().catch(() => []),
        adminApi.getPayouts().catch(() => []),
        adminApi.getPayments().catch(() => []),
        adminApi.getRefunds().catch(() => []),
      ]);

      if (dash) setDashboard(dash);
      setLedgerEntries(ledger || []);
      setPendingCod(cod || []);
      setPayouts(pouts || []);
      setPayments(pmts || []);
      setRefunds(rfnds || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load financial records');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboardData();
  }, [fetchDashboardData]);

  const handleGeneratePartnerSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerIdInput) return;
    try {
      const res = await adminApi.generatePartnerSettlement(partnerIdInput);
      setSettlementResult(res);
      setActionSuccess('Partner settlement statement generated successfully.');
    } catch (err: any) {
      setError(err?.message || 'Failed to generate partner settlement');
    }
  };

  const handleGenerateMerchantSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!merchantIdInput) return;
    try {
      const res = await adminApi.generateMerchantSettlement(merchantIdInput);
      setSettlementResult(res);
      setActionSuccess('Merchant settlement statement generated successfully.');
    } catch (err: any) {
      setError(err?.message || 'Failed to generate merchant settlement');
    }
  };

  const handleApprovePartnerSettlement = async (id: string) => {
    try {
      await adminApi.approvePartnerSettlement(id);
      setActionSuccess('Partner settlement approved and payout scheduled.');
      setSettlementResult(null);
      await fetchDashboardData();
    } catch (err: any) {
      setError(err?.message || 'Failed to approve partner settlement');
    }
  };

  const handleApproveMerchantSettlement = async (id: string) => {
    try {
      await adminApi.approveMerchantSettlement(id);
      setActionSuccess('Merchant settlement approved and payout scheduled.');
      setSettlementResult(null);
      await fetchDashboardData();
    } catch (err: any) {
      setError(err?.message || 'Failed to approve merchant settlement');
    }
  };

  const handleReconcileCod = useCallback(
    async (id: string, adjustment?: number) => {
      try {
        await adminApi.reconcileCod(id, adjustment);
        setActionSuccess('COD handover reconciled successfully.');
        setInspectRecord(null);
        await fetchDashboardData();
      } catch (err: any) {
        setError(err?.message || 'Failed to reconcile COD');
      }
    },
    [fetchDashboardData],
  );

  const handleProcessPayout = useCallback(
    async (id: string) => {
      try {
        await adminApi.processPayout(id);
        setActionSuccess('Payout submitted to payment gateway.');
        setInspectRecord(null);
        await fetchDashboardData();
      } catch (err: any) {
        setError(err?.message || 'Failed to process payout');
      }
    },
    [fetchDashboardData],
  );

  const handleProcessRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.processRefund({
        paymentId: refundPaymentId,
        amountInr: Number.parseFloat(refundAmount),
        destination: refundDestination,
        reason: refundReason,
      });
      setActionSuccess('Customer refund successfully executed.');
      setRefundPaymentId('');
      setRefundAmount('');
      setRefundReason('');
      await fetchDashboardData();
    } catch (err: any) {
      setError(err?.message || 'Failed to process refund');
    }
  };

  const filteredLedger = useMemo(
    () =>
      ledgerEntries.filter((e) => {
        if (ledgerDirectionFilter !== 'ALL' && e.direction !== ledgerDirectionFilter) return false;
        return true;
      }),
    [ledgerEntries, ledgerDirectionFilter],
  );

  const filteredPayouts = useMemo(
    () =>
      payouts.filter((p) => {
        if (payoutStatusFilter !== 'ALL' && p.status !== payoutStatusFilter) return false;
        return true;
      }),
    [payouts, payoutStatusFilter],
  );

  const ledgerColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Entry ID',
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.id.slice(0, 8)}...</span>
        ),
      },
      {
        accessorKey: 'transaction_reference',
        header: 'Tx Reference',
        cell: ({ row }) => (
          <span className="font-medium text-foreground">{row.original.transaction_reference}</span>
        ),
      },
      {
        accessorKey: 'account_type',
        header: 'Account Type',
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.account_type}</span>
        ),
      },
      {
        accessorKey: 'direction',
        header: 'Direction',
        cell: ({ row }) => (
          <Badge variant={row.original.direction === 'DEBIT' ? 'destructive' : 'default'}>
            {row.original.direction}
          </Badge>
        ),
      },
      {
        accessorKey: 'amount_inr',
        header: 'Amount (INR)',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">
            ₹{Number.parseFloat(row.original.amount_inr).toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Description',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs max-w-[200px] truncate block">
            {row.original.description}
          </span>
        ),
      },
      {
        accessorKey: 'created_at',
        header: 'Timestamp',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs">
            {new Date(row.original.created_at).toLocaleString()}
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
              onClick={() => setInspectRecord({ kind: 'ledger', data: row.original })}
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

  const codColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Reconciliation ID',
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.id.slice(0, 8)}...</span>
        ),
      },
      {
        id: 'partner',
        header: 'Partner Phone',
        cell: ({ row }) => (
          <span className="text-foreground">
            {row.original.partner_phone || row.original.partner_id?.slice(0, 8)}
          </span>
        ),
      },
      {
        accessorKey: 'amount_expected_inr',
        header: 'Expected (INR)',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">
            ₹{Number.parseFloat(row.original.amount_expected_inr).toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'amount_deposited_inr',
        header: 'Deposited (INR)',
        cell: ({ row }) => (
          <span className="text-foreground">
            ₹{Number.parseFloat(row.original.amount_deposited_inr).toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'discrepancy_inr',
        header: 'Discrepancy',
        cell: ({ row }) => {
          const val = Number.parseFloat(row.original.discrepancy_inr);
          return (
            <span className={`font-semibold ${val !== 0 ? 'text-destructive' : 'text-primary'}`}>
              ₹{val.toFixed(2)}
            </span>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <Badge variant="secondary">{row.original.status}</Badge>,
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setInspectRecord({ kind: 'cod', data: item })}
              >
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
                <span>View</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                  <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setInspectRecord({ kind: 'cod', data: item })}>
                    <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-4" />
                    Inspect Details
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() =>
                      void handleReconcileCod(item.id, Number.parseFloat(item.discrepancy_inr))
                    }
                  >
                    <HugeiconsIcon
                      icon={CheckmarkCircle02Icon}
                      strokeWidth={2}
                      className="size-4 text-primary"
                    />
                    Reconcile &amp; Clear
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [handleReconcileCod],
  );

  const payoutColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Payout ID',
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.id.slice(0, 8)}...</span>
        ),
      },
      {
        accessorKey: 'recipient_type',
        header: 'Recipient Type',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">{row.original.recipient_type}</span>
        ),
      },
      {
        accessorKey: 'payout_channel',
        header: 'Channel',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs">{row.original.payout_channel}</span>
        ),
      },
      {
        accessorKey: 'net_amount_inr',
        header: 'Net Amount',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">
            ₹{Number.parseFloat(row.original.net_amount_inr).toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'destination_reference',
        header: 'Destination',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs">
            {row.original.destination_reference || 'UPI Verified'}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.status === 'SUCCESS'
                ? 'default'
                : row.original.status === 'FAILED'
                  ? 'destructive'
                  : 'secondary'
            }
          >
            {row.original.status}
          </Badge>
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
                onClick={() => setInspectRecord({ kind: 'payout', data: p })}
              >
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
                <span>View</span>
              </Button>
              {p.status === 'SCHEDULED' && (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                    <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => void handleProcessPayout(p.id)}>
                      <HugeiconsIcon
                        icon={CheckmarkCircle02Icon}
                        strokeWidth={2}
                        className="size-4 text-primary"
                      />
                      Execute Payout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        },
      },
    ],
    [handleProcessPayout],
  );

  return (
    <AdminDataView
      title="Financial Management & Accounting"
      subtitle="Authoritative double-entry ledger, wallets, settlements, COD reconciliation, payments, and payouts."
      onRefresh={() => void fetchDashboardData()}
      refreshLabel="Refresh Financials"
      summary={
        actionSuccess || error ? (
          <div className="space-y-2">
            {actionSuccess && (
              <div className="p-4 rounded-lg bg-primary/10 text-primary border border-primary/20 text-sm flex items-center justify-between">
                <span>Success: {actionSuccess}</span>
                <Button variant="ghost" size="sm" onClick={() => setActionSuccess(null)}>
                  Dismiss
                </Button>
              </div>
            )}
            {error && (
              <div className="p-4 rounded-lg bg-destructive/10 text-destructive border border-destructive/20 text-sm flex items-center justify-between">
                <span>Error: {error}</span>
                <Button variant="ghost" size="sm" onClick={() => setError(null)}>
                  Dismiss
                </Button>
              </div>
            )}
          </div>
        ) : null
      }
      activeTab={activeTab}
      onTabChange={(v) => {
        setActiveTab(v as any);
        setActionSuccess(null);
        setError(null);
      }}
      tabs={[
        {
          value: 'overview',
          label: 'Financial Dashboard',
          render: () => <FinanceOverviewTab dashboard={dashboard} />,
        },
        {
          value: 'ledger',
          label: 'Double-Entry Ledger',
          count: ledgerEntries.length,
          data: filteredLedger,
          columns: ledgerColumns,
          loading,
          error,
          emptyMessage: 'No ledger entries found.',
          itemLabel: 'entries',
          searchPlaceholder: 'Search tx reference, account type, or description...',
          searchPredicate: (e, q) =>
            (e.transaction_reference || '').toLowerCase().includes(q) ||
            (e.account_type || '').toLowerCase().includes(q) ||
            (e.description || '').toLowerCase().includes(q),
          filters: [
            {
              key: 'direction',
              value: ledgerDirectionFilter,
              items: LEDGER_DIRECTION_ITEMS,
              onChange: (v) => setLedgerDirectionFilter(v || 'ALL'),
              placeholder: 'All Directions',
            },
          ],
        },
        {
          value: 'settlements',
          label: 'Settlements',
          render: () => (
            <FinanceSettlementsTab
              partnerIdInput={partnerIdInput}
              setPartnerIdInput={setPartnerIdInput}
              merchantIdInput={merchantIdInput}
              setMerchantIdInput={setMerchantIdInput}
              settlementResult={settlementResult}
              handleGeneratePartnerSettlement={handleGeneratePartnerSettlement}
              handleGenerateMerchantSettlement={handleGenerateMerchantSettlement}
              handleApprovePartnerSettlement={handleApprovePartnerSettlement}
              handleApproveMerchantSettlement={handleApproveMerchantSettlement}
            />
          ),
        },
        {
          value: 'cod',
          label: 'COD Reconciliation',
          count: pendingCod.length,
          data: pendingCod,
          columns: codColumns,
          loading,
          error,
          emptyMessage: 'No pending COD reconciliation records.',
          itemLabel: 'reconciliations',
          searchPlaceholder: 'Search reconciliation ID or partner phone...',
          searchPredicate: (item, q) =>
            (item.id || '').toLowerCase().includes(q) ||
            (item.partner_phone || '').toLowerCase().includes(q),
        },
        {
          value: 'payouts',
          label: 'Payout Management',
          count: payouts.length,
          data: filteredPayouts,
          columns: payoutColumns,
          loading,
          error,
          emptyMessage: 'No payout records found.',
          itemLabel: 'payouts',
          searchPlaceholder: 'Search payout ID, recipient type, channel, or destination...',
          searchPredicate: (p, q) =>
            (p.id || '').toLowerCase().includes(q) ||
            (p.recipient_type || '').toLowerCase().includes(q) ||
            (p.payout_channel || '').toLowerCase().includes(q) ||
            (p.destination_reference || '').toLowerCase().includes(q),
          filters: [
            {
              key: 'status',
              value: payoutStatusFilter,
              items: PAYOUT_STATUS_ITEMS,
              onChange: (v) => setPayoutStatusFilter(v || 'ALL'),
              placeholder: 'All Statuses',
            },
          ],
        },
        {
          value: 'payments',
          label: 'Payments & Refunds',
          render: () => (
            <FinanceRefundsTab
              refundPaymentId={refundPaymentId}
              setRefundPaymentId={setRefundPaymentId}
              refundAmount={refundAmount}
              setRefundAmount={setRefundAmount}
              refundDestination={refundDestination}
              setRefundDestination={setRefundDestination}
              refundReason={refundReason}
              setRefundReason={setRefundReason}
              handleProcessRefund={handleProcessRefund}
              payments={payments}
              refunds={refunds}
            />
          ),
        },
      ]}
    >
      {/* Detail Sheet for Ledger / COD / Payout */}
      <Sheet open={Boolean(inspectRecord)} onOpenChange={(open) => !open && setInspectRecord(null)}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          {inspectRecord?.kind === 'ledger' && (
            <>
              <SheetHeader>
                <SheetTitle>Ledger Entry</SheetTitle>
                <SheetDescription>
                  ID: <span className="font-mono">{inspectRecord.data.id}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Direction</span>
                  <Badge
                    variant={inspectRecord.data.direction === 'DEBIT' ? 'destructive' : 'default'}
                  >
                    {inspectRecord.data.direction}
                  </Badge>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Amount</div>
                    <div className="font-bold mt-0.5">
                      ₹{Number.parseFloat(inspectRecord.data.amount_inr).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Account Type</div>
                    <div className="font-medium mt-0.5">{inspectRecord.data.account_type}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Transaction Reference</div>
                    <div className="font-mono text-xs mt-0.5">
                      {inspectRecord.data.transaction_reference}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Description</div>
                    <div className="mt-0.5">{inspectRecord.data.description}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Timestamp</div>
                    <div className="font-medium mt-0.5">
                      {new Date(inspectRecord.data.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {inspectRecord?.kind === 'cod' && (
            <>
              <SheetHeader>
                <SheetTitle>COD Reconciliation</SheetTitle>
                <SheetDescription>
                  ID: <span className="font-mono">{inspectRecord.data.id}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Status</span>
                  <Badge variant="secondary">{inspectRecord.data.status}</Badge>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Partner</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.partner_phone || inspectRecord.data.partner_id}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Expected Amount</div>
                    <div className="font-semibold mt-0.5">
                      ₹{Number.parseFloat(inspectRecord.data.amount_expected_inr).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Deposited Amount</div>
                    <div className="font-medium mt-0.5">
                      ₹{Number.parseFloat(inspectRecord.data.amount_deposited_inr).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Discrepancy</div>
                    <div className="font-semibold text-destructive mt-0.5">
                      ₹{Number.parseFloat(inspectRecord.data.discrepancy_inr).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
              <SheetFooter className="border-t border-border mt-6 pt-4">
                <Button
                  onClick={() =>
                    void handleReconcileCod(
                      inspectRecord.data.id,
                      Number.parseFloat(inspectRecord.data.discrepancy_inr),
                    )
                  }
                >
                  Reconcile &amp; Clear
                </Button>
              </SheetFooter>
            </>
          )}

          {inspectRecord?.kind === 'payout' && (
            <>
              <SheetHeader>
                <SheetTitle>Payout Record</SheetTitle>
                <SheetDescription>
                  ID: <span className="font-mono">{inspectRecord.data.id}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Status</span>
                  <Badge
                    variant={
                      inspectRecord.data.status === 'SUCCESS'
                        ? 'default'
                        : inspectRecord.data.status === 'FAILED'
                          ? 'destructive'
                          : 'secondary'
                    }
                  >
                    {inspectRecord.data.status}
                  </Badge>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Recipient Type</div>
                    <div className="font-semibold mt-0.5">{inspectRecord.data.recipient_type}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Net Amount</div>
                    <div className="font-bold mt-0.5">
                      ₹{Number.parseFloat(inspectRecord.data.net_amount_inr).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Channel</div>
                    <div className="font-medium mt-0.5">{inspectRecord.data.payout_channel}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Destination</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.destination_reference || 'UPI Verified'}
                    </div>
                  </div>
                </div>
              </div>
              {inspectRecord.data.status === 'SCHEDULED' && (
                <SheetFooter className="border-t border-border mt-6 pt-4">
                  <Button onClick={() => void handleProcessPayout(inspectRecord.data.id)}>
                    Execute Payout
                  </Button>
                </SheetFooter>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
    </AdminDataView>
  );
}
