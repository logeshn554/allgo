'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Card, Chip, Form } from '@heroui/react';
import { AppButton, AppInput, appToast } from '@org/ui-web';
import { formatCurrency } from '@org/utils';
import { driverApi } from '../../../lib/auth';

interface PayoutRow {
  id: string;
  amount: string | number;
  currency?: string;
  status: string;
  requestedAt?: string;
  createdAt?: string;
}

interface RatingsSummary {
  averageRating?: number;
  totalRatings?: number;
}

export function DriverPayoutsPanel() {
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [ratings, setRatings] = useState<RatingsSummary | null>(null);
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const [payoutRes, ratingRes] = await Promise.allSettled([
      driverApi.get<PayoutRow[]>('/partners/payouts'),
      driverApi.get<RatingsSummary>('/partners/ratings'),
    ]);
    if (payoutRes.status === 'fulfilled' && Array.isArray(payoutRes.value)) {
      setPayouts(payoutRes.value);
    }
    if (ratingRes.status === 'fulfilled') {
      setRatings(ratingRes.value);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRequestPayout(e: FormEvent) {
    e.preventDefault();
    const parsed = Number.parseFloat(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      appToast.danger('Invalid amount', 'Enter a payout amount greater than 0.');
      return;
    }
    setSubmitting(true);
    try {
      await driverApi.post('/partners/payouts/request', { amount: parsed });
      setAmount('');
      appToast.success('Payout requested', 'Your payout request has been submitted for settlement.');
      await load();
    } catch (err) {
      appToast.danger('Request failed', err instanceof Error ? err.message : 'Unable to request payout');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {ratings && (ratings.totalRatings ?? 0) > 0 ? (
        <div className="flex items-center justify-between rounded-2xl border border-border bg-surface p-4 shadow-surface">
          <div>
            <p className="text-sm font-semibold text-foreground">Partner Rating</p>
            <p className="text-xs text-muted">Based on {ratings.totalRatings} completed trips</p>
          </div>
          <Chip size="md" color="success" variant="soft">
            ★ {(ratings.averageRating ?? 0).toFixed(2)}
          </Chip>
        </div>
      ) : null}

      <Card className="rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
        <Card.Header>
          <Card.Title className="text-lg font-semibold">Request Earnings Payout</Card.Title>
        </Card.Header>
        <Card.Content>
          <Form onSubmit={handleRequestPayout} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1">
              <AppInput
                name="payoutAmount"
                type="number"
                label="Amount to Withdraw"
                placeholder="Enter amount"
                isRequired
                value={amount}
                onChange={setAmount}
              />
            </div>
            <AppButton type="submit" variant="primary" isLoading={submitting} loadingText="Submitting...">
              Request Payout
            </AppButton>
          </Form>
        </Card.Content>
      </Card>

      {payouts.length > 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-surface">
          <h3 className="text-base font-semibold text-foreground">Payout History</h3>
          <div className="mt-3 divide-y divide-separator">
            {payouts.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {formatCurrency(Number(p.amount), p.currency || 'INR')}
                  </p>
                  <p className="text-xs text-muted">
                    #{p.id.slice(0, 8)}
                  </p>
                </div>
                <Chip size="sm" variant="soft" color={p.status === 'paid' ? 'success' : 'accent'}>
                  {p.status.toUpperCase()}
                </Chip>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
