import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from 'heroui-native/button';
import { OtpInput } from '../primitives/otp-input';

export interface ProofOfDeliveryValues {
  recipientName: string;
  otpCode: string;
  notes: string;
  photoUri?: string | null;
}

export interface ProofOfDeliveryFormProps {
  onPickPhoto?: () => Promise<string | null>;
  onSubmit: (values: ProofOfDeliveryValues) => void;
  isSubmitting?: boolean;
}

export function ProofOfDeliveryForm({
  onPickPhoto,
  onSubmit,
  isSubmitting = false,
}: ProofOfDeliveryFormProps) {
  const [recipientName, setRecipientName] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [notes, setNotes] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  return (
    <View className="border-border gap-3 rounded-3xl border bg-surface shadow-sm p-4">
      <Text className="text-sm font-semibold text-foreground">Proof of Delivery</Text>
      <TextInput
        value={recipientName}
        onChangeText={setRecipientName}
        placeholder="Recipient name"
        className="border-border min-h-11 rounded-xl border bg-background px-3 text-sm text-foreground"
      />
      <OtpInput value={otpCode} onChangeText={setOtpCode} length={4} />
      <TextInput
        value={notes}
        onChangeText={setNotes}
        placeholder="Delivery notes (optional)"
        className="border-border min-h-11 rounded-xl border bg-background px-3 text-sm text-foreground"
      />
      {onPickPhoto ? (
        <Button
          size="sm"
          variant="secondary"
          onPress={async () => {
            const uri = await onPickPhoto();
            if (uri) setPhotoUri(uri);
          }}
        >
          {photoUri ? 'Photo Attached' : 'Capture Delivery Photo'}
        </Button>
      ) : null}
      <Button
        isDisabled={isSubmitting || !recipientName.trim()}
        onPress={() => onSubmit({ recipientName, otpCode, notes, photoUri })}
      >
        Complete Delivery
      </Button>
    </View>
  );
}
