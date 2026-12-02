import { PolicyAuthPanel } from '@org/ui-web';

export default function MerchantLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <PolicyAuthPanel
        appId="merchant"
        title="Allgo Merchant Portal"
        subtitle="Manage your store catalog, hours, and orders"
      />
    </main>
  );
}
