'use client';

import { AdminDataView } from '@/components/common/AdminDataView';
import { CreateCouponModal } from '@/components/orders/CreateCouponModal';
import { OrderDetailDrawer } from '@/components/orders/OrderDetailDrawer';
import { OrdersKpiCards } from '@/components/orders/OrdersKpiCards';
import { adminApi } from '@/lib/api-client';
import { Badge, Button, StatusBadge } from '@allgo/ui';
import { PlusSignIcon, ViewIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

const ORDER_STATUS_ITEMS = {
  ALL: 'All Statuses',
  PLACED: 'Placed',
  MERCHANT_ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  READY: 'Ready',
  DISPATCHED: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export default function OrdersManagementPage() {
  const [activeTab, setActiveTab] = useState<'orders' | 'coupons'>('orders');

  const [orders, setOrders] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelDialog, setShowCancelDialog] = useState(false);

  const [coupons, setCoupons] = useState<any[]>([]);
  const [isLoadingCoupons, setIsLoadingCoupons] = useState(false);
  const [couponsLoaded, setCouponsLoaded] = useState(false);
  const [showNewCouponModal, setShowNewCouponModal] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponDesc, setCouponDesc] = useState('');
  const [couponType, setCouponType] = useState<'PERCENTAGE' | 'FLAT'>('PERCENTAGE');
  const [discountVal, setDiscountVal] = useState('20');
  const [minOrder, setMinOrder] = useState('149');
  const [maxDiscount, setMaxDiscount] = useState('100');
  const [isCreatingCoupon, setIsCreatingCoupon] = useState(false);

  const fetchOrders = useCallback(async () => {
    setIsLoadingOrders(true);
    setOrdersError(null);
    try {
      const data = await adminApi.listAdminOrders(statusFilter);
      setOrders(data);
    } catch (err: any) {
      setOrdersError(err?.message || 'Failed to load orders');
    } finally {
      setIsLoadingOrders(false);
    }
  }, [statusFilter]);

  const fetchCoupons = useCallback(async () => {
    setIsLoadingCoupons(true);
    try {
      const data = await adminApi.listCoupons();
      setCoupons(data);
      setCouponsLoaded(true);
    } catch {
    } finally {
      setIsLoadingCoupons(false);
    }
  }, []);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    if (activeTab === 'coupons' && !couponsLoaded) {
      void fetchCoupons();
    }
  }, [activeTab, couponsLoaded, fetchCoupons]);

  const handleInspectOrder = useCallback(async (orderId: string) => {
    setIsLoadingDetail(true);
    try {
      const detail = await adminApi.getAdminOrderDetail(orderId);
      setSelectedOrder(detail);
    } catch (err: any) {
      alert(`Failed to load order detail: ${err.message}`);
    } finally {
      setIsLoadingDetail(false);
    }
  }, []);

  const handleCancelOrder = async () => {
    if (!selectedOrder || !cancelReason.trim()) return;
    setIsCancelling(true);
    try {
      await adminApi.cancelAdminOrder(selectedOrder.id, cancelReason.trim());
      alert('Order cancelled and refund processed successfully.');
      setShowCancelDialog(false);
      setCancelReason('');
      await handleInspectOrder(selectedOrder.id);
      await fetchOrders();
    } catch (err: any) {
      alert(`Failed to cancel order: ${err.message}`);
    } finally {
      setIsCancelling(false);
    }
  };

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
      alert(`Coupon ${couponCode.toUpperCase()} created successfully!`);
      setShowNewCouponModal(false);
      setCouponCode('');
      setCouponDesc('');
      await fetchCoupons();
    } catch (err: any) {
      alert(`Failed to create coupon: ${err.message}`);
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
        alert(`Failed to update coupon status: ${err.message}`);
      }
    },
    [fetchCoupons],
  );

  const filteredOrders = useMemo(() => {
    if (!statusFilter || statusFilter === 'ALL') return orders || [];
    return (orders || []).filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const orderColumns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'sub_order_number',
        header: 'Order / Group #',
        cell: ({ row }) => {
          const ord = row.original;
          return (
            <div>
              <span className="font-semibold text-foreground">{ord.sub_order_number}</span>
              <div className="text-[11px] text-muted-foreground">{ord.order_group_number}</div>
            </div>
          );
        },
      },
      {
        accessorKey: 'outlet_name',
        header: 'Restaurant / Outlet',
        cell: ({ row }) => {
          const ord = row.original;
          return (
            <div>
              <span className="font-medium text-foreground">{ord.outlet_name}</span>
              <div className="text-xs text-muted-foreground">{ord.business_name}</div>
            </div>
          );
        },
      },
      {
        accessorKey: 'customer_name',
        header: 'Customer',
        cell: ({ row }) => {
          const ord = row.original;
          return (
            <div>
              <span className="font-medium text-foreground">{ord.customer_name}</span>
              <div className="text-xs text-muted-foreground">{ord.customer_phone}</div>
            </div>
          );
        },
      },
      {
        accessorKey: 'total_payable_inr',
        header: 'Amount (INR)',
        cell: ({ row }) => {
          const ord = row.original;
          const amt = Number(ord.total_payable_inr ?? ord.items_total_inr ?? 0).toFixed(2);
          return <span className="font-semibold text-foreground">₹{amt}</span>;
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'created_at',
        header: 'Date & Time',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {new Date(row.original.created_at).toLocaleString()}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleInspectOrder(row.original.id)}
              className="cursor-pointer gap-1.5"
            >
              <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
              <span>Inspect</span>
            </Button>
          </div>
        ),
      },
    ],
    [handleInspectOrder],
  );

  const couponColumns = useMemo<ColumnDef<any>[]>(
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
      title="Multi-Vertical Order Management"
      subtitle="Live governance for Food, Grocery & Retail Orders, Inventory Reservations, Payments & Refunds"
      onRefresh={() => {
        void fetchOrders();
        if (couponsLoaded || activeTab === 'coupons') void fetchCoupons();
      }}
      headerActions={
        activeTab === 'coupons' ? (
          <Button
            size="sm"
            onClick={() => setShowNewCouponModal(true)}
            className="gap-2 cursor-pointer"
          >
            <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} className="size-4" />
            <span>Create Coupon</span>
          </Button>
        ) : undefined
      }
      summary={<OrdersKpiCards orders={orders} />}
      activeTab={activeTab}
      onTabChange={(v) => setActiveTab(v as 'orders' | 'coupons')}
      tabs={[
        {
          value: 'orders',
          label: 'Orders Queue',
          count: orders.length,
          data: filteredOrders,
          columns: orderColumns,
          loading: isLoadingOrders,
          error: ordersError,
          emptyMessage: 'No matching orders found.',
          itemLabel: 'orders',
          searchPlaceholder: 'Search by Order #, Customer, Phone, or Outlet...',
          searchValue: searchQuery,
          onSearchChange: setSearchQuery,
          searchPredicate: (o, q) =>
            (o.sub_order_number || '').toLowerCase().includes(q) ||
            (o.order_group_number || '').toLowerCase().includes(q) ||
            (o.customer_name || '').toLowerCase().includes(q) ||
            (o.customer_phone || '').toLowerCase().includes(q) ||
            (o.outlet_name || '').toLowerCase().includes(q) ||
            (o.business_name || '').toLowerCase().includes(q),
          filters: [
            {
              key: 'status',
              value: statusFilter,
              items: ORDER_STATUS_ITEMS,
              onChange: (val) => setStatusFilter(val || 'ALL'),
              placeholder: 'All Statuses',
            },
          ],
        },
        {
          value: 'coupons',
          label: 'Promotional Coupons',
          count: couponsLoaded ? coupons.length : undefined,
          data: coupons,
          columns: couponColumns,
          loading: isLoadingCoupons,
          emptyMessage: 'No active coupons found.',
          itemLabel: 'coupons',
          searchPlaceholder: 'Search by coupon code or description...',
          searchPredicate: (c, q) =>
            (c.code || '').toLowerCase().includes(q) ||
            (c.description || '').toLowerCase().includes(q),
        },
      ]}
    >
      <OrderDetailDrawer
        selectedOrder={selectedOrder}
        isLoadingDetail={isLoadingDetail}
        onClose={() => setSelectedOrder(null)}
        showCancelDialog={showCancelDialog}
        setShowCancelDialog={setShowCancelDialog}
        cancelReason={cancelReason}
        setCancelReason={setCancelReason}
        handleCancelOrder={handleCancelOrder}
        isCancelling={isCancelling}
      />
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
