'use client';

import { Button, Card, Chip, Tabs } from '@heroui/react';
import type { OrderSummary } from '@org/types';
import { ThemeSwitch } from '@org/ui-web';
import { formatCents } from '@org/utils';
import Link from 'next/link';
import { useState } from 'react';

type OrderQueueTab = 'NEW' | 'PREPARING' | 'READY' | 'HISTORY';

export default function MerchantDashboardPage() {
  const [tab, setTab] = useState<OrderQueueTab>('NEW');
  const [orders] = useState<OrderSummary[]>([]);

  const filtered = orders.filter((order) => {
    if (tab === 'NEW') return order.status === 'PENDING' || order.status === 'CONFIRMED';
    if (tab === 'PREPARING') return order.status === 'PREPARING';
    if (tab === 'READY')
      return order.status === 'READY_FOR_PICKUP' || order.status === 'OUT_FOR_DELIVERY';
    return order.status === 'DELIVERED' || order.status === 'CANCELLED';
  });

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-6 px-6 py-8">
      <header className="flex flex-col gap-4 border-b border-default pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Live Order Kitchen & Dispatch Queue
          </h1>
          <p className="mt-1 text-sm text-muted">
            Accept incoming orders, update preparation readiness, and manage your catalog.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/login">
            <Button variant="primary" size="sm">
              Sign In
            </Button>
          </Link>
          <ThemeSwitch />
        </div>
      </header>

      <Tabs selectedKey={tab} onSelectionChange={(key) => setTab(String(key) as OrderQueueTab)}>
        <Tabs.ListContainer>
          <Tabs.List aria-label="Order queue">
            <Tabs.Tab id="NEW">
              New
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="PREPARING">
              Preparing
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="READY">
              Ready
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="HISTORY">
              History
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>

      {filtered.length === 0 ? (
        <Card>
          <Card.Content>
            <p className="text-sm text-muted">
              Sign in as a merchant to stream and manage live {tab.toLowerCase()} orders.
            </p>
          </Card.Content>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((order) => (
            <Card key={order.id}>
              <Card.Header>
                <Card.Title>{order.deliveryAddress}</Card.Title>
                <Card.Description>{formatCents(order.totalCents)}</Card.Description>
              </Card.Header>
              <Card.Content>
                <Chip>{order.status}</Chip>
              </Card.Content>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
