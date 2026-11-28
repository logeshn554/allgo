'use client';

import { MerchantHeader } from '@/components/MerchantHeader';
import { merchantApi } from '@/lib/api';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  FieldError,
  FieldLabel,
  Input,
  Skeleton,
  Textarea,
  toast,
} from '@allgo/ui';
import { useEffect, useState } from 'react';

const CUSTOMER_WEB_URL = process.env.NEXT_PUBLIC_CUSTOMER_WEB_URL || 'http://localhost:3001';

export default function MerchantChannelSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [merchant, setMerchant] = useState<any>(null);
  const [handle, setHandle] = useState('');
  const [brandTagline, setBrandTagline] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [handleCheck, setHandleCheck] = useState<{
    checking: boolean;
    available?: boolean;
    reason?: string;
  }>({ checking: false });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await merchantApi.getProfile();
        const m = res?.merchant;
        setMerchant(m);
        if (m) {
          setHandle(m.handle || '');
          setBrandTagline(m.brand_tagline || '');
          setDescription(m.description || '');
          setLogoUrl(m.logo_url || '');
          setBannerUrl(m.banner_url || '');
          setWebsiteUrl(m.website_url || '');
          setTagsText(Array.isArray(m.category_tags) ? m.category_tags.join(', ') : '');
        }
      } catch (err: any) {
        setError(err?.message || 'Sign in as a merchant to manage your Brand Channel.');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  useEffect(() => {
    const cleaned = handle.trim().replace(/^@+/, '').toLowerCase();
    const current = (merchant?.handle || '').trim().toLowerCase();
    if (!cleaned || cleaned === current) {
      setHandleCheck({ checking: false });
      return;
    }
    let cancelled = false;
    setHandleCheck({ checking: true });
    const timer = setTimeout(async () => {
      try {
        const res = await merchantApi.checkHandleAvailability(cleaned);
        if (!cancelled) {
          setHandleCheck({ checking: false, available: res.available, reason: res.reason });
        }
      } catch {
        if (!cancelled) setHandleCheck({ checking: false });
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [handle, merchant?.handle]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedHandle = handle.trim().replace(/^@+/, '').toLowerCase();
    if (cleanedHandle && handleCheck.available === false) {
      setError(handleCheck.reason || 'This @handle is unavailable.');
      return;
    }
    setSaving(true);
    try {
      const categoryTags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await merchantApi.updateChannelProfile({
        handle:
          cleanedHandle && cleanedHandle !== (merchant?.handle || '').toLowerCase()
            ? cleanedHandle
            : undefined,
        brandTagline: brandTagline.trim(),
        description: description.trim(),
        logoUrl: logoUrl.trim(),
        bannerUrl: bannerUrl.trim(),
        websiteUrl: websiteUrl.trim(),
        categoryTags,
      });
      setMerchant(res.merchant);
      toast.add({
        title: 'Brand Channel updated',
        description: 'Your public YouTube-style channel has been saved.',
        type: 'success',
        timeout: 3000,
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to save Brand Channel.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <MerchantHeader />
      <main className="mx-auto max-w-4xl space-y-6 px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Brand &amp; Channel Profile</h1>
            <p className="text-sm text-muted-foreground">
              Customize your YouTube-style Brand Channel (@handle, tagline, About description, and
              banner) on AllGo.
            </p>
          </div>
          {merchant?.handle && (
            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              render={
                <a
                  href={`${CUSTOMER_WEB_URL}/@${merchant.handle}`}
                  target="_blank"
                  rel="noreferrer"
                />
              }
            >
              Preview /@{merchant.handle} ↗
            </Button>
          )}
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {loading ? (
          <Card className="p-6 space-y-4">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </Card>
        ) : !merchant ? (
          <Card>
            <CardHeader>
              <CardTitle>No Merchant Profile Found</CardTitle>
              <CardDescription>
                Complete merchant registration first to customize your Brand Channel.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle>{merchant.trade_name || merchant.business_name}</CardTitle>
                  <CardDescription>
                    {Number(merchant.subscriber_count || 0)} subscribers ·{' '}
                    {merchant.is_verified ? 'Verified Brand' : 'Standard Brand'}
                  </CardDescription>
                </div>
                {merchant.handle && <Badge variant="secondary">@{merchant.handle}</Badge>}
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <Field>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel>Brand @handle</FieldLabel>
                    {handleCheck.checking && (
                      <span className="text-xs text-muted-foreground">Checking...</span>
                    )}
                    {!handleCheck.checking && handleCheck.available === true && (
                      <Badge variant="secondary" className="text-[10px] text-emerald-700">
                        Available
                      </Badge>
                    )}
                    {!handleCheck.checking && handleCheck.available === false && (
                      <Badge variant="destructive" className="text-[10px]">
                        Unavailable
                      </Badge>
                    )}
                  </div>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground">
                      @
                    </span>
                    <Input
                      value={handle}
                      onChange={(e) => setHandle(e.target.value.replace(/^@+/, '').toLowerCase())}
                      placeholder="spice-garden"
                      className="pl-8"
                    />
                  </div>
                  {handleCheck.available === false && handleCheck.reason && (
                    <FieldError>{handleCheck.reason}</FieldError>
                  )}
                </Field>

                <Field>
                  <FieldLabel>Channel Tagline</FieldLabel>
                  <Input
                    value={brandTagline}
                    onChange={(e) => setBrandTagline(e.target.value)}
                    placeholder="Authentic South Indian kitchen & spice pantry"
                    maxLength={160}
                  />
                </Field>

                <Field>
                  <FieldLabel>About Description</FieldLabel>
                  <Textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Tell customers about your brand story, specialties, and delivery promise..."
                    rows={4}
                    maxLength={4000}
                  />
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>Logo URL</FieldLabel>
                    <Input
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </Field>
                  <Field>
                    <FieldLabel>Channel Banner URL</FieldLabel>
                    <Input
                      value={bannerUrl}
                      onChange={(e) => setBannerUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </Field>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>Website URL</FieldLabel>
                    <Input
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://yourbrand.in"
                    />
                  </Field>
                  <Field>
                    <FieldLabel>Category Tags (comma-separated)</FieldLabel>
                    <Input
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      placeholder="biryani, south-indian, organic"
                    />
                  </Field>
                </div>

                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving Channel...' : 'Save Brand Channel'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
