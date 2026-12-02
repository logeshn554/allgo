import { PolicyAuthPanel } from '@org/ui-web';

export default function DriverLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <PolicyAuthPanel
        appId="driver"
        title="Allgo Driver Partner"
        subtitle="Sign in to accept deliveries and rides"
      />
    </main>
  );
}
