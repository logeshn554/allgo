import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function MerchantRegisterScreen() {
  return (
    <MobileHomePage
      title="Register Merchant Store"
      subtitle="Set up your storefront on Allgo"
      actionLabel="Back to Login"
      onAction={() => router.back()}
    />
  );
}
