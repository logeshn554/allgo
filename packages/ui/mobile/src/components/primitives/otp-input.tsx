import { useRef, type ComponentRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

export interface OtpInputProps {
  value: string;
  onChangeText: (code: string) => void;
  length?: number;
  autoFocus?: boolean;
}

export function OtpInput({
  value,
  onChangeText,
  length = 6,
  autoFocus = true,
}: OtpInputProps) {
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const digits = value.replace(/\D/g, '').slice(0, length);

  return (
    <View className="gap-2">
      <Pressable
        onPress={() => inputRef.current?.focus()}
        accessibilityRole="button"
        accessibilityLabel="Focus verification code input"
        className="flex-row justify-between gap-2"
      >
        {Array.from({ length }).map((_, idx) => {
          const char = digits[idx] ?? '';
          const isActive = idx === Math.min(digits.length, length - 1);
          return (
            <View
              key={idx}
              className={`min-h-12 flex-1 items-center justify-center rounded-xl border bg-surface ${
                char || isActive ? 'border-accent' : 'border-border'
              }`}
            >
              <Text className="text-lg font-semibold text-foreground">{char}</Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={inputRef}
        value={digits}
        onChangeText={(text) => onChangeText(text.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus={autoFocus}
        maxLength={length}
        accessibilityLabel="One-time verification code"
        placeholder="Tap here or boxes to enter 6-digit code"
        className="border-border min-h-11 rounded-xl border bg-surface px-3 py-2 text-center text-sm text-foreground"
      />
    </View>
  );
}
