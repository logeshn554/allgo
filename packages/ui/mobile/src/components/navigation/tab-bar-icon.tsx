import { Text, View } from 'react-native';

export interface TabBarIconProps {
  label: string;
  focused: boolean;
}

const ICON_GLYPHS: Record<string, string> = {
  home: '⌂',
  explore: '⌕',
  cart: '🛒',
  account: '☺',
  dashboard: '◫',
  orders: '☰',
  products: '◧',
  store: '⌂',
  deliveries: '⛟',
  map: '⌖',
  earnings: '₹',
  profile: '☺',
};

export function TabBarIcon({ label, focused }: TabBarIconProps) {
  const glyph = ICON_GLYPHS[label.toLowerCase()] ?? '•';
  return (
    <View className="items-center justify-center">
      <Text className={`text-base ${focused ? 'text-accent' : 'text-muted'}`}>{glyph}</Text>
    </View>
  );
}
