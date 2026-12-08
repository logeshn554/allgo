import { ScrollView } from 'react-native';
import {
  BusinessForm,
  StoreForm,
  VerificationStatusBanner,
  useToast,
} from '@org/ui-mobile';

export default function MerchantStoreScreen() {
  const { showToast } = useToast();

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <VerificationStatusBanner
        status="approved"
        reason="Your storefront is verified and accepting orders."
      />

      <StoreForm
        initialValues={{
          storeName: 'Allgo Kitchen - Indiranagar',
          addressLine1: '100 Feet Road, Indiranagar',
          city: 'Bengaluru',
          postalCode: '560038',
        }}
        onSubmit={() => {
          showToast({ title: 'Store Updated', description: 'Store details saved', tone: 'success' });
        }}
      />

      <BusinessForm
        initialValues={{
          ownerName: 'Aarav Sharma',
          businessName: 'Allgo Kitchens Pvt Ltd',
        }}
        onSubmit={() => {
          showToast({ title: 'Business Updated', description: 'Business profile saved', tone: 'success' });
        }}
      />
    </ScrollView>
  );
}
