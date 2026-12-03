'use client';

import { useEffect, useState } from 'react';
import { AdminStatCard, AdminWorkspaceTile, type AdminNavIconName } from '@org/ui-web';
import type { DashboardMetrics } from '../../lib/admin-types';
import { adminApi } from '../../lib/auth';

interface KpiCardItem {
  label: string;
  valueKey: keyof DashboardMetrics;
  icon: AdminNavIconName;
  href: string;
  hint: string;
}

const KPI_ITEMS: KpiCardItem[] = [
  {
    label: 'Total Users',
    valueKey: 'totalUsers',
    icon: 'users',
    href: '/users',
    hint: 'Registered platform accounts',
  },
  {
    label: 'Customers',
    valueKey: 'totalCustomers',
    icon: 'customers',
    href: '/users',
    hint: 'Active shopper and rider profiles',
  },
  {
    label: 'Merchants & Chefs',
    valueKey: 'totalMerchants',
    icon: 'merchants',
    href: '/merchants',
    hint: 'Commerce stores and home kitchens',
  },
  {
    label: 'Brands',
    valueKey: 'totalBrands',
    icon: 'verified',
    href: '/merchants',
    hint: 'Verified merchant brands',
  },
  {
    label: 'Stores & Kitchens',
    valueKey: 'totalStores',
    icon: 'merchants',
    href: '/merchants',
    hint: 'Discoverable storefronts',
  },
  {
    label: 'Mobility Partners',
    valueKey: 'totalMobilityPartners',
    icon: 'partners',
    href: '/partners',
    hint: 'Drivers and delivery partners',
  },
  {
    label: 'Total Orders',
    valueKey: 'totalOrders',
    icon: 'orders',
    href: '/orders',
    hint: 'Food, grocery, and retail orders',
  },
  {
    label: 'Total Rides',
    valueKey: 'totalRides',
    icon: 'partners',
    href: '/orders',
    hint: 'Completed and active trips',
  },
];

const QUICK_ROUTES: Array<{
  href: string;
  title: string;
  description: string;
  icon: AdminNavIconName;
}> = [
  {
    href: '/users',
    title: 'Users & Staff Invites',
    description: 'Search platform accounts, suspend users, or invite administrators.',
    icon: 'users',
  },
  {
    href: '/merchants',
    title: 'Merchant Verification',
    description: 'Approve or suspend stores, restaurants, and home kitchens.',
    icon: 'merchants',
  },
  {
    href: '/partners',
    title: 'Mobility Fleet Queue',
    description: 'Review driver KYC documents, capabilities, and vehicles.',
    icon: 'partners',
  },
  {
    href: '/orders',
    title: 'Orders & Rides Feed',
    description: 'Inspect recent orders and ride dispatch activity.',
    icon: 'orders',
  },
  {
    href: '/settings',
    title: 'Settings & Tariff Plans',
    description: 'Manage commission rules, merchant plans, and ride categories.',
    icon: 'settings',
  },
  {
    href: '/devices',
    title: 'Devices & Sessions',
    description: 'Audit active devices and revoke staff sessions.',
    icon: 'devices',
  },
];

export function AdminAnalyticsClient({
  initialMetrics,
}: {
  initialMetrics: DashboardMetrics | null;
}) {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(initialMetrics);

  useEffect(() => {
    setMetrics(initialMetrics);
    if (initialMetrics) {
      return;
    }

    let cancelled = false;
    async function loadMetrics() {
      try {
        const data = await adminApi.get<DashboardMetrics>('/admin/dashboard');
        if (!cancelled) {
          setMetrics(data);
        }
      } catch {
        // Initial layout handles auth redirects if session expired
      }
    }
    void loadMetrics();

    return () => {
      cancelled = true;
    };
  }, [initialMetrics]);

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-label="Platform key metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {KPI_ITEMS.map((item) => (
          <AdminStatCard
            key={item.valueKey}
            label={item.label}
            value={metrics ? metrics[item.valueKey] : null}
            hint={item.hint}
            icon={item.icon}
            href={item.href}
          />
        ))}
      </section>

      <section aria-label="Operations modules" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">Operations Workspace</h2>
            <p className="text-xs text-muted">
              Jump directly to dedicated management modules from the sidebar or below.
            </p>
          </div>
        </div>

        <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {QUICK_ROUTES.map((route) => (
            <AdminWorkspaceTile
              key={route.href}
              href={route.href}
              title={route.title}
              description={route.description}
              icon={route.icon}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
