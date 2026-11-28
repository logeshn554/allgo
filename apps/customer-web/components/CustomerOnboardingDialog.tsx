'use client';

import { useCustomerSession } from '@/components/CustomerSessionContext';
import { API_BASE, notifyAddressUpdated } from '@/lib/api';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  OnboardingDetailsStep,
  toast,
} from '@allgo/ui';
import { useCallback, useEffect, useState } from 'react';

const DISMISS_KEY = 'allgo_onboarding_prompt_dismissed';
const ONBOARDING_FORM_ID = 'customer-onboarding-form';

export function CustomerOnboardingDialog() {
  const session = useCustomerSession();
  const user = session?.user;
  const addresses = session?.addresses ?? [];
  const sessionLoaded = session?.sessionLoaded ?? false;

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasAutoOpened, setHasAutoOpened] = useState(false);

  const missingProfile = Boolean(
    user?.id && (!user.fullName || user.isAutoName || !user.email || !user.phone),
  );
  const hasExistingAddress = addresses.length > 0;
  const needsOnboarding = Boolean(
    sessionLoaded && user?.id && (missingProfile || !hasExistingAddress),
  );

  useEffect(() => {
    if (!needsOnboarding) {
      setOpen(false);
      return;
    }
    if (hasAutoOpened) return;
    setHasAutoOpened(true);
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === user.id) return;
    } catch {}
    setOpen(true);
  }, [needsOnboarding, hasAutoOpened, user?.id]);

  useEffect(() => {
    const onOpenRequested = () => {
      if (needsOnboarding) {
        setOpen(true);
      }
    };
    window.addEventListener('allgo:open-onboarding', onOpenRequested);
    return () => window.removeEventListener('allgo:open-onboarding', onOpenRequested);
  }, [needsOnboarding]);

  const apiCall = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-AllGo-App': 'customer',
        ...(init?.headers || {}),
      },
    });
    const text = await res.text();
    let payload: any = {};
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = {};
      }
    }
    if (!res.ok) {
      const msg = Array.isArray(payload?.message)
        ? payload.message.filter(Boolean).join('. ')
        : payload?.message || 'Unable to save details. Please try again.';
      throw new Error(msg);
    }
    return payload as T;
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen && user?.id) {
      try {
        window.sessionStorage.setItem(DISMISS_KEY, user.id);
      } catch {}
    }
  };

  if (!needsOnboarding || !user?.id) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl gap-0">
        <DialogHeader className="pb-2">
          <DialogTitle>Complete Profile your AllGo account</DialogTitle>
          <DialogDescription>
            Add your profile and delivery details so you can order and track deliveries seamlessly.
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-6 max-h-[56vh] space-y-4 overflow-y-auto px-6">
          <OnboardingDetailsStep
            formId={ONBOARDING_FORM_ID}
            hideActions
            onSavingChange={setSaving}
            user={{
              id: user.id,
              phone: user.phone,
              email: user.email,
              fullName: user.fullName,
              handle: user.handle,
              isAutoName: user.isAutoName,
            }}
            hasExistingAddress={hasExistingAddress}
            collectDeliveryAddress
            apiCall={apiCall}
            onError={(msg) => {
              if (msg) {
                toast.add({
                  title: 'Could not save details',
                  description: msg,
                  type: 'error',
                  timeout: 4500,
                });
              }
            }}
            onInfo={(msg) => {
              if (msg) {
                toast.add({ title: msg, type: 'info', timeout: 3000 });
              }
            }}
            onComplete={async () => {
              setOpen(false);
              try {
                window.sessionStorage.removeItem(DISMISS_KEY);
              } catch {}
              notifyAddressUpdated();
              await session?.refreshSession();
              toast.add({
                title: 'Account setup complete',
                description: 'Your profile and delivery details are saved.',
                type: 'success',
                timeout: 3500,
              });
            }}
          />
        </div>

        <DialogFooter className="flex-col gap-2 border-t border-border/60 pt-4 sm:flex-col">
          <Button
            type="submit"
            form={ONBOARDING_FORM_ID}
            className="h-10 w-full font-semibold"
            disabled={saving}
          >
            {saving ? 'Saving details...' : 'Save & Continue'}
          </Button>
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                className="h-9 w-full text-xs text-muted-foreground"
                disabled={saving}
              />
            }
          >
            Skip for now — I&apos;ll complete this later
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
