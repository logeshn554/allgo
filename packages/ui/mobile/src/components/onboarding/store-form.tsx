import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from 'heroui-native/button';

export interface StoreFormValues {
  storeName: string;
  addressLine1: string;
  city: string;
  postalCode: string;
}

export interface StoreFormProps {
  initialValues?: Partial<StoreFormValues>;
  onSubmit: (values: StoreFormValues) => void;
  isSubmitting?: boolean;
}

export function StoreForm({ initialValues, onSubmit, isSubmitting = false }: StoreFormProps) {
  const [storeName, setStoreName] = useState(initialValues?.storeName ?? '');
  const [addressLine1, setAddressLine1] = useState(initialValues?.addressLine1 ?? '');
  const [city, setCity] = useState(initialValues?.city ?? '');
  const [postalCode, setPostalCode] = useState(initialValues?.postalCode ?? '');

  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Store Name</Text>
        <TextInput
          value={storeName}
          onChangeText={setStoreName}
          placeholder="Store branch name"
          className="border-divider min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Address</Text>
        <TextInput
          value={addressLine1}
          onChangeText={setAddressLine1}
          placeholder="Street address"
          className="border-divider min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <View className="flex-row gap-2">
        <TextInput
          value={city}
          onChangeText={setCity}
          placeholder="City"
          className="border-divider min-h-11 flex-1 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
        <TextInput
          value={postalCode}
          onChangeText={setPostalCode}
          placeholder="Postal code"
          className="border-divider min-h-11 w-32 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <Button
        isDisabled={isSubmitting || !storeName.trim() || !addressLine1.trim() || !city.trim()}
        onPress={() => onSubmit({ storeName, addressLine1, city, postalCode })}
      >
        Save Store
      </Button>
    </View>
  );
}
