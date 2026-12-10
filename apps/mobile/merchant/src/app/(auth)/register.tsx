import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { resolveIdentityRoute } from '@org/auth/client';
import type { VerificationStatus } from '@org/constants';
import {
  BusinessForm,
  DocumentUploadCard,
  StoreForm,
  VerificationStatusBanner,
  WizardShell,
  isValidGeoPoint,
  resolveCoordinatesFromAddress,
  useToast,
  type BusinessFormValues,
  type StoreFormValues,
} from '@org/ui-mobile';
import { mobileMerchantApi } from '../../lib/auth';

const STEPS = [
  { id: 'business', label: 'Business' },
  { id: 'store', label: 'Store' },
  { id: 'review', label: 'Review' },
];

type OnboardResponse = {
  merchantId?: string;
  id?: string;
  merchant?: { id?: string };
};

export default function MerchantRegisterScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const [step, setStep] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [business, setBusiness] = useState<Partial<BusinessFormValues>>({});
  const [store, setStore] = useState<Partial<StoreFormValues>>({});
  const [merchantId, setMerchantId] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('pending');
  const [uploadedDocName, setUploadedDocName] = useState<string | undefined>(undefined);

  const refreshStatus = useCallback(async () => {
    try {
      const identity = await mobileMerchantApi.getMe();
      const route = resolveIdentityRoute(identity, 'merchant');
      if (route === 'home') {
        router.replace('/(tabs)/dashboard');
        return;
      }
      if (route === 'login') {
        router.replace('/(auth)/login');
        return;
      }

      const membership = identity.merchantMemberships?.[0];
      if (membership) {
        const accountId =
          (membership as { merchantAccountId?: string; merchantId?: string }).merchantAccountId ??
          (membership as { merchantAccountId?: string; merchantId?: string }).merchantId;
        if (accountId) setMerchantId(accountId);
        setVerificationStatus(membership.verificationStatus ?? 'pending');
        setStep(2);
      }
    } catch {
      // Keep user on onboarding form if status check fails
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const handleOnboardSubmit = async (storeValues: StoreFormValues) => {
    if (!business.ownerName || !business.businessName || !business.businessType) {
      showToast({
        title: 'Missing Business Info',
        description: 'Please complete your business details first.',
        tone: 'danger',
      });
      setStep(0);
      return;
    }

    setStore(storeValues);
    setIsSubmitting(true);
    try {
      let latitude = storeValues.latitude;
      let longitude = storeValues.longitude;
      if (!isValidGeoPoint(latitude, longitude)) {
        const resolved = await resolveCoordinatesFromAddress({
          addressLine1: storeValues.addressLine1,
          city: storeValues.city,
          state: storeValues.state,
          postalCode: storeValues.postalCode,
        });
        if (!resolved) {
          showToast({
            title: 'Location Required',
            description: 'Could not locate your store address. Tap Use Current GPS or refine your city.',
            tone: 'warning',
          });
          return;
        }
        latitude = resolved.latitude;
        longitude = resolved.longitude;
      }

      const res = await mobileMerchantApi.post<OnboardResponse>('/merchants/onboard', {
        ownerName: business.ownerName,
        businessName: business.businessName,
        businessType: business.businessType,
        storeName: storeValues.storeName,
        addressLine1: storeValues.addressLine1,
        city: storeValues.city,
        state: storeValues.state || storeValues.city,
        postalCode: storeValues.postalCode || '',
        latitude,
        longitude,
        serviceRadiusKm: storeValues.serviceRadiusKm ?? 5,
      });

      const createdId = res.merchantId ?? res.id ?? res.merchant?.id ?? null;
      if (createdId) {
        setMerchantId(createdId);
      }

      await refreshStatus();
      setStep(2);
      showToast({
        title: 'Application Submitted',
        description: 'Your store is now pending verification.',
        tone: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Onboarding Failed',
        description: err instanceof Error ? err.message : 'Failed to submit merchant onboarding',
        tone: 'danger',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDocumentUpload = async (asset: unknown) => {
    if (!merchantId) {
      showToast({
        title: 'Merchant Not Found',
        description: 'Complete business and store onboarding before uploading documents.',
        tone: 'danger',
      });
      return;
    }

    const picked =
      asset && typeof asset === 'object'
        ? (asset as { uri?: string; name?: string })
        : null;
    if (!picked?.uri) {
      showToast({
        title: 'No Document Selected',
        description: 'Please select a valid GST or business registration file to upload.',
        tone: 'warning',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await mobileMerchantApi.post(`/merchants/${merchantId}/documents`, {
        documentType: 'gst',
        documentUrl: picked.uri,
      });
      setUploadedDocName(picked.name || picked.uri.split('/').pop() || 'Uploaded document');
      await refreshStatus();
      showToast({
        title: 'Document Uploaded',
        description: 'Business verification document submitted.',
        tone: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Upload Failed',
        description: err instanceof Error ? err.message : 'Failed to upload document',
        tone: 'danger',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="flex-grow p-6">
      <WizardShell
        title="Register Merchant Store"
        steps={STEPS}
        currentStep={step}
        onBack={step > 0 && !merchantId ? () => setStep((s) => s - 1) : undefined}
        onNext={
          step === 2
            ? () => {
                if (verificationStatus === 'approved') {
                  router.replace('/(tabs)/dashboard');
                } else {
                  void refreshStatus();
                }
              }
            : undefined
        }
        nextLabel={
          step === 2
            ? verificationStatus === 'approved'
              ? 'Go to Dashboard'
              : 'Refresh Status'
            : undefined
        }
        isSubmitting={isSubmitting}
      >
        {step === 0 ? (
          <BusinessForm
            initialValues={business}
            isSubmitting={isSubmitting}
            onSubmit={(values) => {
              setBusiness(values);
              setStep(1);
            }}
          />
        ) : null}

        {step === 1 ? (
          <StoreForm
            initialValues={store}
            isSubmitting={isSubmitting}
            onSubmit={(values) => {
              void handleOnboardSubmit(values);
            }}
          />
        ) : null}

        {step === 2 ? (
          <View className="gap-4">
            <VerificationStatusBanner
              status={verificationStatus}
              onAction={
                verificationStatus === 'approved'
                  ? () => router.replace('/(tabs)/dashboard')
                  : () => void refreshStatus()
              }
              actionLabel={verificationStatus === 'approved' ? 'Go to Dashboard' : 'Check Status'}
            />
            <DocumentUploadCard
              label="Business / GST Document"
              value={uploadedDocName ?? null}
              status={verificationStatus}
              isUploading={isSubmitting}
              onUpload={async (asset) => {
                await handleDocumentUpload(asset);
              }}
            />
          </View>
        ) : null}
      </WizardShell>
    </ScrollView>
  );
}
