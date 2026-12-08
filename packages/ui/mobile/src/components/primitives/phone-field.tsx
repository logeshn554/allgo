import { Text, TextInput, View } from 'react-native';

export interface PhoneFieldProps {
  value: string;
  onChangeText: (phone: string) => void;
  label?: string;
  placeholder?: string;
  error?: string | null;
}

export function PhoneField({
  value,
  onChangeText,
  label = 'Mobile Number',
  placeholder = '9876543210',
  error,
}: PhoneFieldProps) {
  return (
    <View className="gap-1.5">
      <Text className="text-xs font-medium text-muted">{label}</Text>
      <View
        className={`min-h-11 flex-row items-center rounded-xl border bg-surface px-3 ${
          error ? 'border-danger' : 'border-divider'
        }`}
      >
        <Text className="mr-2 text-sm font-semibold text-muted">+91</Text>
        <TextInput
          value={value}
          onChangeText={(t) => onChangeText(t.replace(/\D/g, '').slice(0, 10))}
          keyboardType="phone-pad"
          maxLength={10}
          placeholder={placeholder}
          accessibilityLabel={label}
          className="flex-1 py-2 text-sm text-foreground"
        />
      </View>
      {error ? <Text className="text-xs text-danger">{error}</Text> : null}
    </View>
  );
}
