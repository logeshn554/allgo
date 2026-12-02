import { Button, Card, Chip } from '@heroui/react';
import { ThemeSwitch } from '@org/ui-web';
import Link from 'next/link';

const PARTNER_MODULES = [
  {
    title: 'KYC & Approval Status',
    description: 'Upload driving license, registration certificate, and track verification.',
  },
  {
    title: 'Earnings & COD Ledger',
    description: 'Review trip payouts, incentives, and cash-on-delivery settlements.',
  },
  {
    title: 'Active Shift Summary',
    description: 'Inspect completed deliveries, rides, and performance ratings.',
  },
] as const;

export default function DriverPortalHomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-8 px-6 py-10">
      <header className="flex flex-col gap-4 border-b border-default pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <Chip color="accent">Partner Portal</Chip>
            <span className="text-xs text-muted">4 Verticals Active</span>
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
            AllGo Partner Delivery Web
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Fleet onboarding, KYC verification status, earnings ledger, and shift history.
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

      <section className="grid gap-4 md:grid-cols-3">
        {PARTNER_MODULES.map((item) => (
          <Card key={item.title}>
            <Card.Header>
              <Card.Title>{item.title}</Card.Title>
              <Card.Description>{item.description}</Card.Description>
            </Card.Header>
            <Card.Content>
              <Link href="/login">
                <Button variant="outline" size="sm">
                  Open Workspace
                </Button>
              </Link>
            </Card.Content>
          </Card>
        ))}
      </section>
    </main>
  );
}
