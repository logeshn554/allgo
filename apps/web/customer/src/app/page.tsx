'use client';

import { Alert, Button, Card, Chip, Input, Label, Spinner, Tabs, TextField } from '@heroui/react';
import type { MerchantSummary, PaginatedResponse, ProductSummary } from '@org/types';
import { ThemeSwitch } from '@org/ui-web';
import { formatCents } from '@org/utils';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function CustomerHomePage() {
  const apiBaseUrl = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3333';
  const [search, setSearch] = useState('');
  const [vertical, setVertical] = useState<'ALL' | 'FOOD' | 'GROCERY'>('ALL');
  const [merchants, setMerchants] = useState<MerchantSummary[]>([]);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadStorefront() {
      setLoading(true);
      setError(null);
      try {
        const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
        const [merchantsRes, productsRes] = await Promise.all([
          fetch(`${apiBaseUrl}/api/v1/merchants`),
          fetch(`${apiBaseUrl}/api/v1/products${query}`),
        ]);
        if (!active) return;

        if (merchantsRes.ok) {
          const data = (await merchantsRes.json()) as PaginatedResponse<MerchantSummary>;
          setMerchants(data.items ?? []);
        }
        if (productsRes.ok) {
          const data = (await productsRes.json()) as PaginatedResponse<ProductSummary>;
          setProducts(data.items ?? []);
        }
      } catch {
        if (active) setError('Unable to reach API server. Start API on port 3333.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadStorefront();
    return () => {
      active = false;
    };
  }, [apiBaseUrl, search]);

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-8 px-6 py-8">
      <header className="flex flex-col gap-4 border-b border-default pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Chip color="accent">AllGo</Chip>
            <span className="text-xs text-muted">On-demand Commerce & Delivery</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            Discover Local Stores & Products
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/login">
            <Button variant="outline" size="sm">
              Sign In
            </Button>
          </Link>
          <Link href="/signup">
            <Button variant="primary" size="sm">
              Create Account
            </Button>
          </Link>
          <ThemeSwitch />
        </div>
      </header>

      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <TextField value={search} onChange={setSearch} className="max-w-sm" fullWidth>
          <Label>Search Products</Label>
          <Input type="search" fullWidth />
        </TextField>

        <Tabs
          selectedKey={vertical}
          onSelectionChange={(key) =>
            setVertical(key === 'FOOD' || key === 'GROCERY' ? key : 'ALL')
          }
        >
          <Tabs.ListContainer>
            <Tabs.List aria-label="Service vertical">
              <Tabs.Tab id="ALL">
                All
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="FOOD">
                Food
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="GROCERY">
                Grocery
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      </section>

      {error ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{error}</Alert.Title>
          </Alert.Content>
        </Alert>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-3 py-8">
          <Spinner />
          <span className="text-sm text-muted">Loading storefront...</span>
        </div>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Live Merchants</h2>
        {merchants.length === 0 ? (
          <Card>
            <Card.Content>
              <p className="text-sm text-muted">
                No merchants found yet. Run database seed to load starter stores.
              </p>
            </Card.Content>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {merchants.map((merchant) => (
              <Card key={merchant.id}>
                <Card.Header>
                  <Card.Title>{merchant.name}</Card.Title>
                  <Card.Description>{merchant.address}</Card.Description>
                </Card.Header>
                <Card.Content>
                  <Chip color={merchant.isOpen ? 'success' : 'default'}>
                    {merchant.isOpen ? 'Open' : 'Closed'}
                  </Chip>
                </Card.Content>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Featured Products</h2>
        {products.length === 0 ? (
          <Card>
            <Card.Content>
              <p className="text-sm text-muted">No products available yet.</p>
            </Card.Content>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <Card key={product.id}>
                <Card.Header>
                  <Card.Title>{product.name}</Card.Title>
                  {product.description ? (
                    <Card.Description>{product.description}</Card.Description>
                  ) : null}
                </Card.Header>
                <Card.Content className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">
                    {formatCents(product.priceCents)}
                  </span>
                  <Chip color={product.isAvailable ? 'success' : 'default'}>
                    {product.isAvailable ? 'Available' : 'Out of stock'}
                  </Chip>
                </Card.Content>
              </Card>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
