import { Text, TextInput, View } from 'react-native';

export interface OtpInputProps {
  value: string;
  onChangeText: (code: string) => void;
  length?: number;
}

export function OtpInput({ value, onChangeText, length = 6 }: OtpInputProps) {
  const digits = value.replace(/\D/g, '').slice(0, length);

  return (
    <View className="gap-2">
      <View className="flex-row justify-between gap-2">
        {Array.from({ length }).map((_, idx) => {
          const char = digits[idx] ?? '';
          return (
            <View
              key={idx}
              className={`min-h-12 flex-1 items-center justify-center rounded-xl border bg-surface ${
                char ? 'border-accent' : 'border-divider'
              }`}
            >
              <Text className="text-lg font-semibold text-foreground">{char}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        value={digits}
        onChangeText={(text) => onChangeText(text.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        accessibilityLabel="One-time verification code"
        placeholder="Enter 6-digit code"
        className="border-divider min-h-11 rounded-xl border bg-surface px-3 py-2 text-center text-sm text-foreground"
      />
    </View>
  );
}
