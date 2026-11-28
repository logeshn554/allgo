'use client';

import { AdminDataTable } from '@/components/common/AdminDataView';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@allgo/ui';
import { ViewIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import type React from 'react';
import { useMemo, useState } from 'react';

const REFUND_DESTINATION_ITEMS = {
  WALLET: 'Customer Wallet',
  ORIGINAL_METHOD: 'Original Payment Method',
};

const PAYMENT_STATUS_ITEMS = {
  ALL: 'All Statuses',
  CAPTURED: 'Captured',
  FAILED: 'Failed',
  PENDING: 'Pending',
};

interface FinanceRefundsTabProps {
  refundPaymentId: string;
  setRefundPaymentId: (id: string) => void;
  refundAmount: string;
  setRefundAmount: (amt: string) => void;
  refundDestination: 'WALLET' | 'ORIGINAL_METHOD';
  setRefundDestination: (d: 'WALLET' | 'ORIGINAL_METHOD') => void;
  refundReason: string;
  setRefundReason: (r: string) => void;
  handleProcessRefund: (e: React.FormEvent) => Promise<void>;
  payments: any[];
  refunds: any[];
}

export function FinanceRefundsTab({
  refundPaymentId,
  setRefundPaymentId,
  refundAmount,
  setRefundAmount,
  refundDestination,
  setRefundDestination,
  refundReason,
  setRefundReason,
  handleProcessRefund,
  payments,
  refunds,
}: FinanceRefundsTabProps) {
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('ALL');
  const [inspectRecord, setInspectRecord] = useState<{
    kind: 'payment' | 'refund';
    data: any;
  } | null>(null);

  const filteredPayments = useMemo(
    () =>
      payments.filter((pm) => {
        if (paymentStatusFilter !== 'ALL' && pm.status !== paymentStatusFilter) return false;
        return true;
      }),
    [payments, paymentStatusFilter],
  );

  const paymentColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Payment ID',
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.id?.slice(0, 8)}...</span>
        ),
      },
      {
        accessorKey: 'order_group_id',
        header: 'Order Group',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.order_group_id ? `${row.original.order_group_id.slice(0, 8)}...` : 'N/A'}
          </span>
        ),
      },
      {
        accessorKey: 'payment_method',
        header: 'Method',
      },
      {
        accessorKey: 'amount_inr',
        header: 'Amount',
        cell: ({ row }) => (
          <span className="font-semibold text-foreground">
            ₹{Number.parseFloat(row.original.amount_inr || '0').toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.status === 'CAPTURED'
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
        accessorKey: 'created_at',
        header: 'Date',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs">
            {row.original.created_at
              ? new Date(row.original.created_at).toLocaleDateString()
              : 'N/A'}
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
              onClick={() => setInspectRecord({ kind: 'payment', data: row.original })}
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

  const refundColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Refund ID',
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.id?.slice(0, 8)}...</span>
        ),
      },
      {
        accessorKey: 'payment_id',
        header: 'Payment ID',
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.payment_id?.slice(0, 8)}...</span>
        ),
      },
      {
        accessorKey: 'destination',
        header: 'Destination',
      },
      {
        accessorKey: 'amount_inr',
        header: 'Amount',
        cell: ({ row }) => (
          <span className="font-semibold text-destructive">
            ₹{Number.parseFloat(row.original.amount_inr || '0').toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'reason',
        header: 'Reason',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs">{row.original.reason}</span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge variant={row.original.status === 'PROCESSED' ? 'default' : 'secondary'}>
            {row.original.status}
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
              onClick={() => setInspectRecord({ kind: 'refund', data: row.original })}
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
      {/* Issue Refund Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Process Customer Refund</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleProcessRefund}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Payment ID</Label>
              <Input
                type="text"
                value={refundPaymentId}
                onChange={(e) => setRefundPaymentId(e.target.value)}
                placeholder="UUID or Payment Ref"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">
                Refund Amount (INR)
              </Label>
              <Input
                type="number"
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder="e.g. 150.00"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Destination</Label>
              <Select
                value={refundDestination}
                items={REFUND_DESTINATION_ITEMS}
                onValueChange={(val) => setRefundDestination((val as any) ?? 'WALLET')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Destination" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="WALLET">Customer Wallet</SelectItem>
                    <SelectItem value="ORIGINAL_METHOD">Original Payment Method</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Reason</Label>
              <Input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="e.g. Order cancelled"
                required
              />
            </div>
            <div>
              <Button type="submit" variant="destructive" className="w-full">
                Submit Refund
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Payments Table */}
      <div className="space-y-3">
        <div className="text-lg font-semibold tracking-tight">Recent Payment Transactions</div>
        <AdminDataTable
          data={filteredPayments}
          columns={paymentColumns}
          emptyMessage="No payment transactions recorded."
          itemLabel="payments"
          searchPlaceholder="Search payment ID, order group, or method..."
          searchPredicate={(pm, q) =>
            (pm.id || '').toLowerCase().includes(q) ||
            (pm.order_group_id || '').toLowerCase().includes(q) ||
            (pm.payment_method || '').toLowerCase().includes(q)
          }
          filters={[
            {
              key: 'status',
              value: paymentStatusFilter,
              items: PAYMENT_STATUS_ITEMS,
              onChange: (v) => setPaymentStatusFilter(v || 'ALL'),
              placeholder: 'All Statuses',
            },
          ]}
        />
      </div>

      {/* Refunds Table */}
      <div className="space-y-3">
        <div className="text-lg font-semibold tracking-tight">Processed Refunds</div>
        <AdminDataTable
          data={refunds}
          columns={refundColumns}
          emptyMessage="No refund records found."
          itemLabel="refunds"
          searchPlaceholder="Search refund ID, payment ID, or reason..."
          searchPredicate={(rf, q) =>
            (rf.id || '').toLowerCase().includes(q) ||
            (rf.payment_id || '').toLowerCase().includes(q) ||
            (rf.reason || '').toLowerCase().includes(q)
          }
        />
      </div>

      {/* Payment / Refund Detail Sheet */}
      <Sheet open={Boolean(inspectRecord)} onOpenChange={(open) => !open && setInspectRecord(null)}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          {inspectRecord?.kind === 'payment' && (
            <>
              <SheetHeader>
                <SheetTitle>Payment Transaction</SheetTitle>
                <SheetDescription>
                  ID: <span className="font-mono">{inspectRecord.data.id}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Status</span>
                  <Badge
                    variant={
                      inspectRecord.data.status === 'CAPTURED'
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
                    <div className="text-xs text-muted-foreground">Amount</div>
                    <div className="font-bold mt-0.5">
                      ₹{Number.parseFloat(inspectRecord.data.amount_inr || '0').toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Method</div>
                    <div className="font-medium mt-0.5">{inspectRecord.data.payment_method}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Order Group ID</div>
                    <div className="font-mono text-xs mt-0.5">
                      {inspectRecord.data.order_group_id || 'N/A'}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Created At</div>
                    <div className="font-medium mt-0.5">
                      {inspectRecord.data.created_at
                        ? new Date(inspectRecord.data.created_at).toLocaleString()
                        : 'N/A'}
                    </div>
                  </div>
                </div>
              </div>
              <SheetFooter className="border-t border-border mt-6 pt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setRefundPaymentId(inspectRecord.data.id || '');
                    setRefundAmount(String(inspectRecord.data.amount_inr || ''));
                    setInspectRecord(null);
                  }}
                >
                  Prefill Refund Form
                </Button>
              </SheetFooter>
            </>
          )}

          {inspectRecord?.kind === 'refund' && (
            <>
              <SheetHeader>
                <SheetTitle>Refund Record</SheetTitle>
                <SheetDescription>
                  ID: <span className="font-mono">{inspectRecord.data.id}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-4 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Status</span>
                  <Badge
                    variant={inspectRecord.data.status === 'PROCESSED' ? 'default' : 'secondary'}
                  >
                    {inspectRecord.data.status}
                  </Badge>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Refund Amount</div>
                    <div className="font-bold text-destructive mt-0.5">
                      ₹{Number.parseFloat(inspectRecord.data.amount_inr || '0').toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Destination</div>
                    <div className="font-medium mt-0.5">{inspectRecord.data.destination}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Payment ID</div>
                    <div className="font-mono text-xs mt-0.5">{inspectRecord.data.payment_id}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Reason</div>
                    <div className="font-medium mt-0.5">{inspectRecord.data.reason}</div>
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
