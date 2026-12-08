import { Pressable, ScrollView, Text } from 'react-native';

export interface CategoryChip {
  id: string;
  label: string;
}

export interface CategoryChipsProps {
  categories: CategoryChip[];
  selectedId?: string | null;
  onSelect: (id: string | null) => void;
}

export function CategoryChips({ categories, selectedId, onSelect }: CategoryChipsProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2">
      {categories.map((cat) => {
        const selected = cat.id === selectedId;
        return (
          <Pressable
            key={cat.id}
            onPress={() => onSelect(selected ? null : cat.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={cat.label}
            className={`mr-2 min-h-10 justify-center rounded-full border px-4 ${
              selected ? 'border-accent bg-accent' : 'border-divider bg-surface'
            }`}
          >
            <Text className={`text-xs font-semibold ${selected ? 'text-white' : 'text-foreground'}`}>
              {cat.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
