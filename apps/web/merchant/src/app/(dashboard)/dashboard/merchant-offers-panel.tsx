'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button, Card, Chip, Form } from '@heroui/react';
import { AppButton, AppInput, AppSelect, appToast } from '@org/ui-web';
import { merchantApi } from '../../../lib/auth';

interface OfferRow {
  id: string;
  title: string;
  code?: string | null;
  discountType: 'percentage' | 'flat';
  discountValue: string | number;
  minOrderAmount?: string | number | null;
  isActive: boolean;
}

export function MerchantOffersPanel({ storeId }: { storeId: string }) {
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'flat'>('percentage');
  const [discountValue, setDiscountValue] = useState('');
  const [minOrderAmount, setMinOrderAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadOffers = useCallback(async () => {
    if (!storeId) {
      setOffers([]);
      return;
    }
    try {
      const res = await merchantApi.get<OfferRow[]>(`/catalog/stores/${storeId}/offers`);
      setOffers(Array.isArray(res) ? res : []);
    } catch {
      setOffers([]);
    }
  }, [storeId]);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  async function handleCreateOffer(e: FormEvent) {
    e.preventDefault();
    const val = Number.parseFloat(discountValue);
    if (!storeId || title.trim().length < 2 || !Number.isFinite(val) || val <= 0) {
      appToast.danger('Invalid offer', 'Enter an offer title and a valid discount value.');
      return;
    }
    setSubmitting(true);
    try {
      const now = new Date();
      const ends = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      await merchantApi.post('/catalog/offers', {
        storeId,
        title: title.trim(),
        code: code.trim() ? code.trim().toUpperCase() : undefined,
        discountType,
        discountValue: val,
        minOrderAmount: minOrderAmount.trim() ? Number.parseFloat(minOrderAmount) : undefined,
        startsAt: now.toISOString(),
        endsAt: ends.toISOString(),
        isActive: true,
      });
      setTitle('');
      setCode('');
      setDiscountValue('');
      setMinOrderAmount('');
      appToast.success('Offer created', 'Customers can now apply this promo at checkout.');
      await loadOffers();
    } catch (err) {
      appToast.danger('Create failed', err instanceof Error ? err.message : 'Unable to create offer');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
        <Card.Header>
          <Card.Title className="text-lg font-semibold">Create Store Offer / Promo Code</Card.Title>
        </Card.Header>
        <Card.Content>
          <Form onSubmit={handleCreateOffer} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <AppInput name="title" label="Offer Title" placeholder="Weekend Feast" isRequired value={title} onChange={setTitle} />
            <AppInput name="code" label="Promo Code" placeholder="SAVE20" value={code} onChange={setCode} />
            <AppSelect
              label="Type"
              value={discountType}
              onChange={(v) => setDiscountType(v as 'percentage' | 'flat')}
              options={[
                { value: 'percentage', label: 'Percentage (%)' },
                { value: 'flat', label: 'Flat Amount' },
              ]}
            />
            <AppInput name="discountValue" type="number" label="Value" placeholder="15" isRequired value={discountValue} onChange={setDiscountValue} />
            <AppInput name="minOrderAmount" type="number" label="Min Order" placeholder="Optional" value={minOrderAmount} onChange={setMinOrderAmount} />
            <AppButton type="submit" variant="primary" isLoading={submitting} loadingText="Creating...">
              Create Offer
            </AppButton>
          </Form>
        </Card.Content>
      </Card>

      <div className="rounded-2xl border border-border bg-surface p-5 shadow-surface">
        <h3 className="text-base font-semibold text-foreground">Active Store Offers ({offers.length})</h3>
        {offers.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No offers created for this store yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-separator">
            {offers.map((offer) => (
              <div key={offer.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{offer.title}</span>
                    {offer.code ? (
                      <Chip size="sm" color="accent" variant="soft">{offer.code}</Chip>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted">
                    {offer.discountType === 'percentage'
                      ? `${offer.discountValue}% off`
                      : `Flat ₹${offer.discountValue} off`}
                    {offer.minOrderAmount ? ` · Min order ₹${offer.minOrderAmount}` : ''}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="danger-soft"
                  onPress={async () => {
                    try {
                      await merchantApi.delete(`/catalog/offers/${offer.id}`);
                      appToast.info('Offer removed');
                      await loadOffers();
                    } catch (err) {
                      appToast.danger('Delete failed', err instanceof Error ? err.message : 'Unable to delete offer');
                    }
                  }}
                >
                  Delete
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
