import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

export interface SelectOption<T extends string = string> {
  label: string;
  value: T;
}

export interface SelectFieldProps<T extends string = string> {
  label: string;
  value?: T;
  placeholder?: string;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
}

export function SelectField<T extends string = string>({
  label,
  value,
  placeholder = 'Select an option',
  options,
  onChange,
}: SelectFieldProps<T>) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <View className="gap-1.5">
      <Text className="text-xs font-medium text-muted">{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label}
        className="border-divider min-h-11 justify-center rounded-xl border bg-surface px-3 py-2.5"
      >
        <Text className={`text-sm ${selected ? 'text-foreground' : 'text-muted'}`}>
          {selected ? selected.label : placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          className="flex-1 justify-end bg-black/50"
        >
          <View className="border-divider max-h-96 rounded-t-3xl border-t bg-background p-4">
            <Text className="mb-3 text-base font-semibold text-foreground">{label}</Text>
            <ScrollView>
              <View className="gap-2">
                {options.map((option) => (
                  <Pressable
                    key={option.value}
                    onPress={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={option.label}
                    className={`min-h-11 justify-center rounded-xl border px-3 py-2.5 ${
                      option.value === value
                        ? 'border-accent bg-accent/10'
                        : 'border-divider bg-surface'
                    }`}
                  >
                    <Text className="text-sm font-medium text-foreground">{option.label}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
