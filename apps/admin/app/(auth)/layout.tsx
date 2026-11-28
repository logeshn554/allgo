import type React from 'react';

export const metadata = {
  title: 'AllGo Admin - Authentication',
  description: 'Sign in to AllGo Admin Control Console',
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-muted/30 flex flex-col items-center justify-center px-4 py-12">
      {children}
    </div>
  );
}
