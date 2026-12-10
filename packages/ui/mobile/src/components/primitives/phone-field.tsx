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
  placeholder = 'Enter mobile number',
  error,
}: PhoneFieldProps) {
  return (
    <View className="gap-1.5">
      <Text className="text-xs font-semibold text-muted">{label}</Text>
      <View
        className={`min-h-12 flex-row items-center rounded-full border bg-background px-4 ${
          error ? 'border-danger' : 'border-border'
        }`}
      >
        <Text className="mr-2.5 text-sm font-bold text-foreground">+91</Text>
        <View className="mr-2.5 h-5 w-px bg-border" />
        <TextInput
          value={value}
          onChangeText={(t) => onChangeText(t.replace(/\D/g, '').slice(0, 10))}
          keyboardType="phone-pad"
          maxLength={10}
          placeholder={placeholder}
          accessibilityLabel={label}
          className="flex-1 py-2.5 text-sm font-medium text-foreground"
        />
      </View>
      {error ? <Text className="text-xs font-medium text-danger">{error}</Text> : null}
    </View>
  );
}
