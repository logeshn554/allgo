import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { resolveIdentityRoute } from '@org/auth/client';
import { PARTNER_CAPABILITIES, type PartnerCapability, type VerificationStatus } from '@org/constants';
import {
  DocumentUploadCard,
  MapPreview,
  SignOutButton,
  detectCurrentLocation,
  isValidGeoPoint,
  resolveCoordinatesFromAddress,
  VehicleForm,
  VerificationStatusBanner,
  WizardShell,
  useToast,
  type VehicleFormValues,
} from '@org/ui-mobile';
import { mobileDriverApi } from '../../lib/auth';
import { useSession } from '../../store/session';

const ONBOARDING_STEPS = [
  { id: 'profile', label: 'Profile' },
  { id: 'vehicle', label: 'Vehicle' },
  { id: 'documents', label: 'Documents' },
];

type PartnerDocumentType = 'driving_license' | 'national_id' | 'police_clearance';

export default function DriverRegisterScreen() {
  const { showToast } = useToast();
  const { signOut } = useSession();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus | null>(null);

  const [currentStep, setCurrentStep] = useState(0);
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('');
  const [serviceLatitude, setServiceLatitude] = useState('');
  const [serviceLongitude, setServiceLongitude] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [capabilities, setCapabilities] = useState<PartnerCapability[]>([PARTNER_CAPABILITIES.DELIVERY]);
  const [vehicle, setVehicle] = useState<Partial<VehicleFormValues>>({});

  const [documents, setDocuments] = useState<Record<PartnerDocumentType, { url: string | null; number: string }>>({
    driving_license: { url: null, number: '' },
    national_id: { url: null, number: '' },
    police_clearance: { url: null, number: '' },
  });

  const refreshIdentity = useCallback(async () => {
    setIsLoading(true);
    try {
      const identity = await mobileDriverApi.getMe();
      const route = resolveIdentityRoute(identity, 'driver');
      if (route === 'home') {
        router.replace('/(tabs)/home');
        return;
      }
      if (route === 'login') {
        router.replace('/(auth)/login');
        return;
      }
      if (identity.mobilityPartner?.verificationStatus) {
        setVerificationStatus(identity.mobilityPartner.verificationStatus as VerificationStatus);
        if (identity.mobilityPartner.fullName) {
          setFullName((prev) => prev || identity.mobilityPartner!.fullName);
        }
        const partnerMeta = identity.mobilityPartner as { city?: string };
        if (partnerMeta.city) {
          setCity((prev) => prev || partnerMeta.city!);
        }
      } else {
        setVerificationStatus(null);
      }
    } catch {
      // Keep onboarding form accessible if profile isn't created yet
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshIdentity();
  }, [refreshIdentity]);

  const toggleCapability = (cap: PartnerCapability) => {
    setCapabilities((prev) =>
      prev.includes(cap) ? (prev.length > 1 ? prev.filter((c) => c !== cap) : prev) : [...prev, cap]
    );
  };

  const handleSubmitAll = async () => {
    if (!fullName.trim() || !city.trim()) {
      showToast({ title: 'Missing profile details', description: 'Enter your full name and city.', tone: 'warning' });
      setCurrentStep(0);
      return;
    }
    if (!vehicle.make?.trim() || !vehicle.model?.trim() || !vehicle.registrationNumber?.trim()) {
      showToast({ title: 'Missing vehicle details', description: 'Complete your vehicle information.', tone: 'warning' });
      setCurrentStep(1);
      return;
    }
    if (!documents.driving_license.url) {
      showToast({ title: 'Missing license', description: 'Upload your driving license to continue.', tone: 'warning' });
      return;
    }

    setIsSubmitting(true);
    try {
      let lat = Number(serviceLatitude);
      let lng = Number(serviceLongitude);
      if (!isValidGeoPoint(lat, lng)) {
        const resolved = await resolveCoordinatesFromAddress({ city });
        if (!resolved) {
          showToast({
            title: 'Service location required',
            description: 'Tap Use Current GPS or enter a recognizable city name.',
            tone: 'warning',
          });
          setCurrentStep(0);
          return;
        }
        lat = resolved.latitude;
        lng = resolved.longitude;
        setServiceLatitude(lat.toFixed(6));
        setServiceLongitude(lng.toFixed(6));
      }

      await mobileDriverApi.post('/partners/onboard', {
        fullName: fullName.trim(),
        city: city.trim(),
        serviceLatitude: lat,
        serviceLongitude: lng,
        capabilities,
        vehicle: {
          vehicleType: vehicle.vehicleType ?? 'motorcycle',
          make: vehicle.make.trim(),
          model: vehicle.model.trim(),
          registrationNumber: vehicle.registrationNumber.trim(),
        },
      });

      const docTypes: PartnerDocumentType[] = ['driving_license', 'national_id', 'police_clearance'];
      for (const documentType of docTypes) {
        const doc = documents[documentType];
        if (doc.url) {
          await mobileDriverApi.post('/partners/documents', {
            documentType,
            documentNumber: doc.number.trim() || undefined,
            documentUrl: doc.url,
          });
        }
      }

      showToast({
        title: 'Application submitted',
        description: 'We will notify you once your documents are verified.',
        tone: 'success',
      });
      await refreshIdentity();
    } catch (err) {
      showToast({
        title: 'Submission failed',
        description: err instanceof Error ? err.message : 'Unable to submit driver application',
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

  if (verificationStatus && verificationStatus !== 'approved') {
    return (
      <ScrollView className="flex-1 bg-background" contentContainerClassName="flex-grow justify-center p-6 gap-4">
        <VerificationStatusBanner
          status={verificationStatus}
          actionLabel={verificationStatus === 'rejected' ? 'Re-upload Documents' : 'Refresh Status'}
          onAction={() => {
            if (verificationStatus === 'rejected') {
              setVerificationStatus(null);
              setCurrentStep(2);
              return;
            }
            void refreshIdentity();
          }}
        />
        <SignOutButton
          onSignOut={async () => {
            await signOut();
            router.replace('/(auth)/login');
          }}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="flex-grow p-6">
      <WizardShell
        title="Driver Onboarding"
        steps={ONBOARDING_STEPS}
        currentStep={currentStep}
        isSubmitting={isSubmitting}
        onBack={currentStep > 0 ? () => setCurrentStep((s) => Math.max(s - 1, 0)) : undefined}
        onNext={
          currentStep === 1
            ? undefined
            : () => {
                if (currentStep < ONBOARDING_STEPS.length - 1) {
                  setCurrentStep((s) => s + 1);
                  return;
                }
                void handleSubmitAll();
              }
        }
        nextLabel={currentStep === ONBOARDING_STEPS.length - 1 ? 'Submit Application' : 'Continue'}
      >
        {currentStep === 0 && (
          <View className="gap-4">
            <View className="gap-1">
              <Text className="text-sm font-medium text-foreground">Full Name</Text>
              <TextInput
                className="rounded-lg border border-border bg-surface px-3 py-2 text-foreground"
                placeholder="Enter your full name"
                value={fullName}
                onChangeText={setFullName}
              />
            </View>
            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-sm font-medium text-foreground">Service City & GPS</Text>
                <Pressable
                  disabled={isLocating}
                  onPress={async () => {
                    setIsLocating(true);
                    try {
                      const detected = await detectCurrentLocation();
                      if (!detected) {
                        showToast({
                          title: 'GPS unavailable',
                          description: 'Enter your service city manually and we will locate it.',
                          tone: 'warning',
                        });
                        return;
                      }
                      if (detected.city) setCity(detected.city);
                      setServiceLatitude(detected.latitude.toFixed(6));
                      setServiceLongitude(detected.longitude.toFixed(6));
                      showToast({
                        title: 'Location detected',
                        description: detected.city || detected.displayName,
                        tone: 'success',
                      });
                    } finally {
                      setIsLocating(false);
                    }
                  }}
                  className="rounded-lg border border-accent bg-accent/10 px-3 py-1.5"
                >
                  <Text className="text-xs font-semibold text-accent">
                    {isLocating ? 'Locating...' : 'Use Current GPS'}
                  </Text>
                </Pressable>
              </View>
              <TextInput
                className="rounded-lg border border-border bg-surface px-3 py-2 text-foreground"
                placeholder="Enter your city"
                value={city}
                onChangeText={setCity}
              />
            </View>
            <View className="flex-row gap-3">
              <View className="flex-1 gap-1">
                <Text className="text-sm font-medium text-foreground">Service Latitude</Text>
                <TextInput
                  className="rounded-lg border border-border bg-surface px-3 py-2 text-foreground"
                  placeholder="Auto-resolved"
                  keyboardType="numeric"
                  value={serviceLatitude}
                  onChangeText={setServiceLatitude}
                />
              </View>
              <View className="flex-1 gap-1">
                <Text className="text-sm font-medium text-foreground">Service Longitude</Text>
                <TextInput
                  className="rounded-lg border border-border bg-surface px-3 py-2 text-foreground"
                  placeholder="Auto-resolved"
                  keyboardType="numeric"
                  value={serviceLongitude}
                  onChangeText={setServiceLongitude}
                />
              </View>
            </View>
            {isValidGeoPoint(Number(serviceLatitude), Number(serviceLongitude)) ? (
              <MapPreview
                point={{ latitude: Number(serviceLatitude), longitude: Number(serviceLongitude) }}
                label={city.trim() || 'Service Area'}
                compact
              />
            ) : null}
            <View className="gap-2">
              <Text className="text-sm font-medium text-foreground">Capabilities</Text>
              <View className="flex-row gap-3">
                {([PARTNER_CAPABILITIES.DELIVERY, PARTNER_CAPABILITIES.RIDE] as PartnerCapability[]).map((cap) => {
                  const selected = capabilities.includes(cap);
                  return (
                    <Pressable
                      key={cap}
                      onPress={() => toggleCapability(cap)}
                      className={`rounded-lg border px-4 py-2 ${selected ? 'border-accent bg-accent/10' : 'border-border bg-surface'}`}
                    >
                      <Text className="capitalize text-foreground">{cap}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        )}

        {currentStep === 1 && (
          <VehicleForm
            initialValues={vehicle}
            isSubmitting={isSubmitting}
            onSubmit={(values) => {
              setVehicle(values);
              setCurrentStep(2);
            }}
          />
        )}

        {currentStep === 2 && (
          <View className="gap-4">
            <DocumentUploadCard
              label="Driver License (Required)"
              status={documents.driving_license.url ? 'under_review' : 'pending'}
              value={documents.driving_license.url}
              onUpload={async (asset) => {
                if (asset && typeof asset === 'object' && 'uri' in asset && typeof asset.uri === 'string') {
                  const uri = asset.uri;
                  setDocuments((prev) => ({ ...prev, driving_license: { ...prev.driving_license, url: uri } }));
                }
              }}
            />
            <DocumentUploadCard
              label="National ID (Optional)"
              status={documents.national_id.url ? 'under_review' : 'pending'}
              value={documents.national_id.url}
              onUpload={async (asset) => {
                if (asset && typeof asset === 'object' && 'uri' in asset && typeof asset.uri === 'string') {
                  const uri = asset.uri;
                  setDocuments((prev) => ({ ...prev, national_id: { ...prev.national_id, url: uri } }));
                }
              }}
            />
            <DocumentUploadCard
              label="Police Clearance (Optional)"
              status={documents.police_clearance.url ? 'under_review' : 'pending'}
              value={documents.police_clearance.url}
              onUpload={async (asset) => {
                if (asset && typeof asset === 'object' && 'uri' in asset && typeof asset.uri === 'string') {
                  const uri = asset.uri;
                  setDocuments((prev) => ({ ...prev, police_clearance: { ...prev.police_clearance, url: uri } }));
                }
              }}
            />
          </View>
        )}
      </WizardShell>
    </ScrollView>
  );
}
