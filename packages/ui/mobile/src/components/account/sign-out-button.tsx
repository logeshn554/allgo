import { useState } from 'react';
import { Button } from 'heroui-native/button';
import { ConfirmDialog } from '../primitives/confirm-dialog';

export interface SignOutButtonProps {
  onSignOut: () => void;
  label?: string;
}

export function SignOutButton({ onSignOut, label = 'Sign Out' }: SignOutButtonProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <>
      <Button variant="danger" onPress={() => setConfirmOpen(true)}>
        {label}
      </Button>
      <ConfirmDialog
        visible={confirmOpen}
        title="Sign out?"
        description="You will need to verify your phone number again to sign back in."
        confirmLabel={label}
        destructive
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          onSignOut();
        }}
      />
    </>
  );
}
