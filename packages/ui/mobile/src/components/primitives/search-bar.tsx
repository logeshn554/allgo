import { Pressable, Text, TextInput, View } from 'react-native';

export interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

export function SearchBar({ value, onChangeText, placeholder = 'Search...' }: SearchBarProps) {
  return (
    <View className="border-divider min-h-11 flex-row items-center gap-2 rounded-xl border bg-surface px-3">
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        className="flex-1 py-2 text-sm text-foreground"
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          className="min-h-8 min-w-8 items-center justify-center"
        >
          <Text className="text-xs font-medium text-muted">Clear</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
