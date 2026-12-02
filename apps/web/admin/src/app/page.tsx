'use client';

import { Alert, Button, Card, Chip } from '@heroui/react';
import { useCallback, useEffect, useState } from 'react';
import { AdminShell } from '../components/admin-shell';

interface HealthPayload {
  status?: string;
  details?: {
    database?: { status?: string };
  };
}

export default function AdminDashboardPage() {
  const apiBaseUrl = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3333';
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [merchantCount, setMerchantCount] = useState<number | null>(null);
  const [productCount, setProductCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthRes, merchantsRes, productsRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/health`),
        fetch(`${apiBaseUrl}/api/v1/merchants`),
        fetch(`${apiBaseUrl}/api/v1/products`),
      ]);
      if (healthRes.ok) {
        setHealth((await healthRes.json()) as HealthPayload);
      }
      if (merchantsRes.ok) {
        const data = (await merchantsRes.json()) as { meta?: { total?: number } };
        setMerchantCount(data.meta?.total ?? 0);
      }
      if (productsRes.ok) {
        const data = (await productsRes.json()) as { meta?: { total?: number } };
        setProductCount(data.meta?.total ?? 0);
      }
    } catch {
      setError('Unable to reach API server on port 3333.');
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const dbStatus = health?.details?.database?.status === 'up';

  return (
    <AdminShell>
      <div className="flex flex-col gap-4 border-b border-default pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Operations Overview</h1>
          <p className="mt-1 text-sm text-muted">
            Platform metrics and real-time infrastructure telemetry.
          </p>
        </div>
        <Button variant="secondary" size="sm" isDisabled={loading} onPress={loadMetrics}>
          {loading ? 'Refreshing...' : 'Refresh Metrics'}
        </Button>
      </div>

      {error ? (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{error}</Alert.Title>
          </Alert.Content>
        </Alert>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <Card.Header>
            <Card.Title>API Gateway</Card.Title>
            <Card.Description>NestJS + PassportJS</Card.Description>
          </Card.Header>
          <Card.Content>
            <Chip color={health?.status === 'ok' ? 'success' : 'default'}>
              {health?.status === 'ok' ? 'Healthy' : 'Offline'}
            </Chip>
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <Card.Title>PostgreSQL</Card.Title>
            <Card.Description>Prisma 7 Terminus Check</Card.Description>
          </Card.Header>
          <Card.Content>
            <Chip color={dbStatus ? 'success' : 'default'}>{dbStatus ? 'Up' : 'Unknown'}</Chip>
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <Card.Title>Live Merchants</Card.Title>
            <Card.Description>Registered stores</Card.Description>
          </Card.Header>
          <Card.Content>
            <span className="text-2xl font-bold text-foreground">
              {merchantCount !== null ? merchantCount : '--'}
            </span>
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <Card.Title>Catalog Products</Card.Title>
            <Card.Description>Active SKUs</Card.Description>
          </Card.Header>
          <Card.Content>
            <span className="text-2xl font-bold text-foreground">
              {productCount !== null ? productCount : '--'}
            </span>
          </Card.Content>
        </Card>
      </section>
    </AdminShell>
  );
}
