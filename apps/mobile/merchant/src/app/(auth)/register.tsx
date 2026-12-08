import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import {
  BusinessForm,
  StoreForm,
  VerificationStatusBanner,
  WizardShell,
  useToast,
  type BusinessFormValues,
  type StoreFormValues,
} from '@org/ui-mobile';

const STEPS = [
  { id: 'business', label: 'Business' },
  { id: 'store', label: 'Store' },
  { id: 'review', label: 'Review' },
];

export default function MerchantRegisterScreen() {
  const { showToast } = useToast();
  const [step, setStep] = useState(0);
  const [business, setBusiness] = useState<Partial<BusinessFormValues>>({});
  const [store, setStore] = useState<Partial<StoreFormValues>>({});

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="flex-grow p-6">
      <WizardShell
        title="Register Merchant Store"
        steps={STEPS}
        currentStep={step}
        onBack={step > 0 ? () => setStep((s) => s - 1) : undefined}
        onNext={
          step === 2
            ? () => {
                showToast({
                  title: 'Application Submitted',
                  description: 'Your store is under review',
                  tone: 'success',
                });
                router.replace('/(tabs)/dashboard');
              }
            : undefined
        }
        nextLabel={step === 2 ? 'Go to Dashboard' : undefined}
      >
        {step === 0 ? (
          <BusinessForm
            initialValues={business}
            onSubmit={(values) => {
              setBusiness(values);
              setStep(1);
            }}
          />
        ) : null}

        {step === 1 ? (
          <StoreForm
            initialValues={store}
            onSubmit={(values) => {
              setStore(values);
              setStep(2);
            }}
          />
        ) : null}

        {step === 2 ? (
          <View className="gap-4">
            <VerificationStatusBanner
              status="pending"
              reason="Your business and store details are ready for verification."
            />
          </View>
        ) : null}
      </WizardShell>
    </ScrollView>
  );
}
