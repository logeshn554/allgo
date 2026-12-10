'use client';

import { useEffect, useMemo, useState } from 'react';
import { Chip, Tabs } from '@heroui/react';
import { AdminDataTable, AppSelect, type AdminDataTableColumn } from '@org/ui-web';
import type { AdminOrderRow, AdminRideRow } from '../../../lib/admin-types';
import { adminApi } from '../../../lib/auth';

const ORDER_STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'created', label: 'Created' },
  { value: 'payment_pending', label: 'Payment Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'merchant_accepted', label: 'Merchant Accepted' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'ready_for_pickup', label: 'Ready for Pickup' },
  { value: 'partner_assigned', label: 'Partner Assigned' },
  { value: 'picked_up', label: 'Picked Up' },
  { value: 'in_transit', label: 'In Transit' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'refunded', label: 'Refunded' },
];

const RIDE_STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'searching_partner', label: 'Searching Partner' },
  { value: 'handoff_offered', label: 'Handoff Offered' },
  { value: 'partner_assigned', label: 'Partner Assigned' },
  { value: 'partner_arrived', label: 'Partner Arrived' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled_by_customer', label: 'Cancelled by Customer' },
  { value: 'cancelled_by_partner', label: 'Cancelled by Partner' },
  { value: 'cancelled_by_system', label: 'Cancelled by System' },
];

function orderStatusColor(status: string): 'success' | 'warning' | 'danger' | 'accent' | 'default' {
  if (status === 'delivered' || status === 'completed') return 'success';
  if (status.startsWith('cancelled') || status === 'failed' || status === 'refunded') return 'danger';
  if (
    status === 'confirmed' ||
    status === 'merchant_accepted' ||
    status === 'preparing' ||
    status === 'ready_for_pickup' ||
    status === 'partner_assigned' ||
    status === 'partner_arrived' ||
    status === 'picked_up' ||
    status === 'in_transit' ||
    status === 'in_progress'
  ) {
    return 'accent';
  }
  if (
    status === 'created' ||
    status === 'payment_pending' ||
    status === 'requested' ||
    status === 'searching_partner' ||
    status === 'handoff_offered'
  ) {
    return 'warning';
  }
  return 'default';
}

export function AdminOrdersClient({
  initialOrders,
  initialRides,
}: {
  initialOrders: AdminOrderRow[] | null;
  initialRides: AdminRideRow[] | null;
}) {
  const [orders, setOrders] = useState<AdminOrderRow[] | null>(initialOrders);
  const [rides, setRides] = useState<AdminRideRow[] | null>(initialRides);
  const [tab, setTab] = useState<'orders' | 'rides'>('orders');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setOrders(initialOrders);
    setRides(initialRides);
    if (initialOrders !== null && initialRides !== null) {
      return;
    }

    let cancelled = false;
    async function loadOrdersAndRides() {
      const [o, r] = await Promise.all([
        adminApi.get<AdminOrderRow[]>('/admin/orders').catch(() => [] as AdminOrderRow[]),
        adminApi.get<AdminRideRow[]>('/admin/rides').catch(() => [] as AdminRideRow[]),
      ]);
      if (!cancelled) {
        setOrders(o);
        setRides(r);
      }
    }
    void loadOrdersAndRides();

    return () => {
      cancelled = true;
    };
  }, [initialOrders, initialRides]);

  const filteredOrders = useMemo(() => {
    if (!orders) return null;
    const term = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!term) return true;
      return [o.orderNumber, o.storeNameSnapshot, o.orderType, o.status, o.paymentMethod]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [orders, search, statusFilter]);

  const filteredRides = useMemo(() => {
    if (!rides) return null;
    const term = search.trim().toLowerCase();
    return rides.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!term) return true;
      return [r.pickupAddress, r.dropoffAddress, r.status, r.paymentMethod]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [rides, search, statusFilter]);

  const orderColumns: AdminDataTableColumn<AdminOrderRow>[] = useMemo(
    () => [
      {
        id: 'orderNumber',
        header: 'Order',
        allowsSorting: true,
        sortValue: (o) => o.orderNumber,
        cell: (o) => (
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">
              #{o.orderNumber} · {o.storeNameSnapshot}
            </span>
            <span className="text-xs text-muted capitalize">{o.orderType.replace(/_/g, ' ')}</span>
          </div>
        ),
      },
      {
        id: 'paymentMethod',
        header: 'Payment',
        allowsSorting: true,
        sortValue: (o) => o.paymentMethod,
        cell: (o) => (
          <span className="text-xs text-muted capitalize">
            {o.paymentMethod} ({o.paymentStatus})
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        allowsSorting: true,
        sortValue: (o) => o.status,
        cell: (o) => (
          <Chip size="sm" variant="soft" color={orderStatusColor(o.status)}>
            <Chip.Label className="capitalize">{o.status.replace(/_/g, ' ')}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'totalAmount',
        header: 'Total',
        align: 'end',
        allowsSorting: true,
        sortValue: (o) => Number(o.totalAmount) || 0,
        cell: (o) => (
          <span className="text-sm font-semibold text-foreground tabular-nums">
            {o.currency} {o.totalAmount}
          </span>
        ),
      },
    ],
    [],
  );

  const rideColumns: AdminDataTableColumn<AdminRideRow>[] = useMemo(
    () => [
      {
        id: 'route',
        header: 'Route',
        allowsSorting: true,
        sortValue: (r) => r.pickupAddress.toLowerCase(),
        cell: (r) => (
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">
              {r.pickupAddress} to {r.dropoffAddress}
            </span>
            <span className="text-xs text-muted">
              {r.estimatedDistanceKm.toFixed(1)} km · {r.estimatedDurationMin} min
            </span>
          </div>
        ),
      },
      {
        id: 'paymentMethod',
        header: 'Payment',
        allowsSorting: true,
        sortValue: (r) => r.paymentMethod,
        cell: (r) => <span className="text-xs text-muted capitalize">{r.paymentMethod}</span>,
      },
      {
        id: 'status',
        header: 'Status',
        allowsSorting: true,
        sortValue: (r) => r.status,
        cell: (r) => (
          <Chip size="sm" variant="soft" color={orderStatusColor(r.status)}>
            <Chip.Label className="capitalize">{r.status.replace(/_/g, ' ')}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'estimatedFare',
        header: 'Est. Fare',
        align: 'end',
        allowsSorting: true,
        sortValue: (r) => Number(r.estimatedFare) || 0,
        cell: (r) => (
          <span className="text-sm font-semibold text-foreground tabular-nums">
            INR {r.estimatedFare}
          </span>
        ),
      },
    ],
    [],
  );

  const filterBar = (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <Tabs
        className='w-full'
        selectedKey={tab}
        onSelectionChange={(key) => {
          setTab(key === 'rides' ? 'rides' : 'orders');
          setStatusFilter('all');
          setSearch('');
        }}
        aria-label="Orders and rides view switcher"
      >
        <Tabs.ListContainer>
          <Tabs.List>
            <Tabs.Tab id="orders">
              Orders ({orders?.length ?? 0})
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="rides">
              Rides ({rides?.length ?? 0})
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>

      <div className="w-44">
        <AppSelect
          label=""
          value={statusFilter}
          onChange={setStatusFilter}
          options={tab === 'rides' ? RIDE_STATUS_OPTIONS : ORDER_STATUS_OPTIONS}
        />
      </div>
    </div>
  );

  if (tab === 'rides') {
    return (
      <AdminDataTable
        title="Orders & Rides Feed"
        description="Inspect latest commerce orders and passenger ride requests."
        items={filteredRides}
        getRowKey={(r) => r.id}
        columns={rideColumns}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search pickup, dropoff, status..."
        filterBar={filterBar}
        emptyIcon="partners"
        emptyTitle="No ride requests yet"
        emptyDescription="Passenger ride requests and active trips will appear here."
      />
    );
  }

  return (
    <AdminDataTable
      title="Orders & Rides Feed"
      description="Inspect latest commerce orders and passenger ride requests."
      items={filteredOrders}
      getRowKey={(o) => o.id}
      columns={orderColumns}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search order number, store, status..."
      filterBar={filterBar}
      emptyIcon="orders"
      emptyTitle="No orders recorded yet"
      emptyDescription="Customer marketplace orders will appear here once placed."
    />
  );
}
