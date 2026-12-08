import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import {
  DocumentUploadCard,
  VehicleForm,
  WizardShell,
  useToast,
  type VehicleFormValues,
} from '@org/ui-mobile';

const ONBOARDING_STEPS = [
  { id: 'vehicle', label: 'Vehicle' },
  { id: 'documents', label: 'Documents' },
];

export default function DriverRegisterScreen() {
  const [currentStep, setCurrentStep] = useState(0);
  const next = () => setCurrentStep((s) => Math.min(s + 1, ONBOARDING_STEPS.length - 1));
  const back = () => setCurrentStep((s) => Math.max(s - 1, 0));
  const [vehicle, setVehicle] = useState<Partial<VehicleFormValues>>({});
  const [licenseUri, setLicenseUri] = useState<string | null>(null);
  const { showToast } = useToast();

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="flex-grow p-6">
      <WizardShell
        title="Driver Onboarding"
        steps={ONBOARDING_STEPS}
        currentStep={currentStep}
        onBack={currentStep > 0 ? back : undefined}
        onNext={() => {
          if (currentStep === 0) {
            next();
            return;
          }
          showToast({
            title: 'Application submitted',
            description: 'We will notify you once your documents are verified.',
            tone: 'success',
          });
          router.replace('/(tabs)/home');
        }}
        nextLabel={currentStep === ONBOARDING_STEPS.length - 1 ? 'Submit Application' : 'Continue'}
      >
        {currentStep === 0 ? (
          <VehicleForm
            initialValues={vehicle}
            onSubmit={(values) => {
              setVehicle(values);
              next();
            }}
          />
        ) : (
          <View className="gap-4">
            <DocumentUploadCard
              label="Driver License"
              status={licenseUri ? 'under_review' : 'pending'}
              value={licenseUri}
              onUpload={async (asset) => {
                if (asset && typeof asset === 'object' && 'uri' in asset && typeof asset.uri === 'string') {
                  setLicenseUri(asset.uri);
                }
              }}
            />
          </View>
        )}
      </WizardShell>
    </ScrollView>
  );
}
