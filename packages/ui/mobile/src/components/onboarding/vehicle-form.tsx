import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from 'heroui-native/button';
import { SelectField } from '../primitives/select-field';

export interface VehicleFormValues {
  vehicleType: 'bicycle' | 'scooter' | 'motorcycle' | 'car' | 'van';
  make: string;
  model: string;
  registrationNumber: string;
}

export interface VehicleFormProps {
  initialValues?: Partial<VehicleFormValues>;
  onSubmit: (values: VehicleFormValues) => void;
  isSubmitting?: boolean;
}

export function VehicleForm({ initialValues, onSubmit, isSubmitting = false }: VehicleFormProps) {
  const [vehicleType, setVehicleType] = useState<VehicleFormValues['vehicleType']>(
    initialValues?.vehicleType ?? 'motorcycle',
  );
  const [make, setMake] = useState(initialValues?.make ?? '');
  const [model, setModel] = useState(initialValues?.model ?? '');
  const [registrationNumber, setRegistrationNumber] = useState(
    initialValues?.registrationNumber ?? '',
  );

  return (
    <View className="gap-3">
      <SelectField
        label="Vehicle Type"
        value={vehicleType}
        onChange={setVehicleType}
        options={[
          { label: 'Bicycle', value: 'bicycle' },
          { label: 'Scooter', value: 'scooter' },
          { label: 'Motorcycle', value: 'motorcycle' },
          { label: 'Car', value: 'car' },
          { label: 'Van', value: 'van' },
        ]}
      />
      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Make</Text>
        <TextInput
          value={make}
          onChangeText={setMake}
          placeholder="Honda"
          className="border-divider min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Model</Text>
        <TextInput
          value={model}
          onChangeText={setModel}
          placeholder="Activa 6G"
          className="border-divider min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Registration Number</Text>
        <TextInput
          value={registrationNumber}
          onChangeText={setRegistrationNumber}
          placeholder="KA01AB1234"
          className="border-divider min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <Button
        isDisabled={isSubmitting || !make.trim() || !model.trim() || !registrationNumber.trim()}
        onPress={() => onSubmit({ vehicleType, make, model, registrationNumber })}
      >
        Save Vehicle
      </Button>
    </View>
  );
}
