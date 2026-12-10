import { Pressable, Text, TextInput, View } from 'react-native';

export interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

export function SearchBar({ value, onChangeText, placeholder = 'Search...' }: SearchBarProps) {
  return (
    <View className="min-h-12 flex-row items-center gap-2.5 rounded-full border border-border bg-surface px-4 shadow-sm">
      <View className="h-2.5 w-2.5 rounded-full bg-accent" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        className="flex-1 py-2.5 text-sm font-medium text-foreground"
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          className="min-h-8 items-center justify-center rounded-full bg-background px-2.5"
        >
          <Text className="text-xs font-semibold text-muted">Clear</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
