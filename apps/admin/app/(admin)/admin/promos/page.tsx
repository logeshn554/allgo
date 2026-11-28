'use client';

import { AdminDataView } from '@/components/common/AdminDataView';
import { CreateCouponModal } from '@/components/orders/CreateCouponModal';
import { adminApi } from '@/lib/api-client';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle } from '@allgo/ui';
import { PlusSignIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

export default function AdminPromosPage() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewCouponModal, setShowNewCouponModal] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponDesc, setCouponDesc] = useState('');
  const [couponType, setCouponType] = useState<'PERCENTAGE' | 'FLAT'>('PERCENTAGE');
  const [discountVal, setDiscountVal] = useState('20');
  const [minOrder, setMinOrder] = useState('149');
  const [maxDiscount, setMaxDiscount] = useState('100');
  const [isCreatingCoupon, setIsCreatingCoupon] = useState(false);

  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.listCoupons();
      setCoupons(Array.isArray(data) ? data : []);
    } catch {
      setCoupons([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCoupons();
  }, [fetchCoupons]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    setIsCreatingCoupon(true);
    try {
      await adminApi.createCoupon({
        code: couponCode.trim().toUpperCase(),
        description: couponDesc.trim() || undefined,
        discountPercentage: couponType === 'PERCENTAGE' ? Number(discountVal) : undefined,
        flatDiscountInr: couponType === 'FLAT' ? Number(discountVal) : undefined,
        minOrderAmountInr: Number(minOrder) || 0,
        maxDiscountInr: couponType === 'PERCENTAGE' ? Number(maxDiscount) || undefined : undefined,
      });
      setShowNewCouponModal(false);
      setCouponCode('');
      setCouponDesc('');
      await fetchCoupons();
    } catch (err: any) {
      alert(`Failed to create coupon: ${err?.message || 'Error'}`);
    } finally {
      setIsCreatingCoupon(false);
    }
  };

  const handleToggleCoupon = useCallback(
    async (couponId: string, currentStatus: boolean) => {
      try {
        await adminApi.toggleCoupon(couponId, !currentStatus);
        await fetchCoupons();
      } catch (err: any) {
        alert(`Failed to update coupon: ${err?.message || 'Error'}`);
      }
    },
    [fetchCoupons],
  );

  const activeCount = coupons.filter((c) => c.isActive !== false && c.is_active !== false).length;

  const columns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Coupon Code',
        cell: ({ row }) => (
          <span className="font-bold text-primary font-mono text-sm">{row.original.code}</span>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Description',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-sm">{row.original.description || '—'}</span>
        ),
      },
      {
        id: 'discount',
        header: 'Discount',
        cell: ({ row }) => {
          const c = row.original;
          return (
            <span className="font-semibold text-foreground text-sm">
              {c.discount_percentage
                ? `${c.discount_percentage}% OFF`
                : `₹${c.flat_discount_inr} FLAT`}
            </span>
          );
        },
      },
      {
        id: 'rules',
        header: 'Rules (Min / Cap)',
        cell: ({ row }) => {
          const c = row.original;
          return (
            <span className="text-xs text-muted-foreground">
              Min Order: ₹{Number(c.min_order_amount_inr || 0).toFixed(0)}
              {c.max_discount_inr ? ` • Max Cap: ₹${Number(c.max_discount_inr).toFixed(0)}` : ''}
            </span>
          );
        },
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ row }) => {
          const active = Boolean(row.original.is_active);
          return (
            <Badge
              variant={active ? 'outline' : 'secondary'}
              className={
                active ? 'border-primary/30 bg-primary/10 text-primary' : 'text-muted-foreground'
              }
            >
              {active ? 'ACTIVE' : 'INACTIVE'}
            </Badge>
          );
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Toggle</div>,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="text-end">
              <Button
                size="sm"
                variant={c.is_active ? 'destructive' : 'default'}
                onClick={() => void handleToggleCoupon(c.id, c.is_active)}
                className="cursor-pointer"
              >
                {c.is_active ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          );
        },
      },
    ],
    [handleToggleCoupon],
  );

  return (
    <AdminDataView
      title="Promotions & Campaigns"
      subtitle="Manage discount codes, minimum basket thresholds, and active campaign toggles across verticals."
      onRefresh={() => void fetchCoupons()}
      headerActions={
        <Button size="sm" onClick={() => setShowNewCouponModal(true)} className="gap-2">
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} className="size-4" />
          <span>Create Campaign</span>
        </Button>
      }
      summary={
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader>
              <CardDescription>Total Campaigns</CardDescription>
              <CardTitle className="text-2xl">{coupons.length}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Active Coupons</CardDescription>
              <CardTitle className="text-2xl text-green-600">{activeCount}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Paused Coupons</CardDescription>
              <CardTitle className="text-2xl">{coupons.length - activeCount}</CardTitle>
            </CardHeader>
          </Card>
        </div>
      }
      data={coupons}
      columns={columns}
      loading={loading}
      emptyMessage="No active coupons found."
      itemLabel="coupons"
      searchPlaceholder="Search by coupon code or description..."
      searchPredicate={(c, q) =>
        (c.code || '').toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q)
      }
    >
      <CreateCouponModal
        showNewCouponModal={showNewCouponModal}
        setShowNewCouponModal={setShowNewCouponModal}
        couponCode={couponCode}
        setCouponCode={setCouponCode}
        couponDesc={couponDesc}
        setCouponDesc={setCouponDesc}
        couponType={couponType}
        setCouponType={setCouponType}
        discountVal={discountVal}
        setDiscountVal={setDiscountVal}
        minOrder={minOrder}
        setMinOrder={setMinOrder}
        maxDiscount={maxDiscount}
        setMaxDiscount={setMaxDiscount}
        isCreatingCoupon={isCreatingCoupon}
        handleCreateCoupon={handleCreateCoupon}
      />
    </AdminDataView>
  );
}
