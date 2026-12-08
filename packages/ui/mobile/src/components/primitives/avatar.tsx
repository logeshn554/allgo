import { Image, Text, View } from 'react-native';

export interface AvatarProps {
  name: string;
  uri?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
};

export function Avatar({ name, uri, size = 'md' }: AvatarProps) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  if (uri) {
    return (
      <Image
        source={{ uri }}
        accessibilityLabel={`${name} avatar`}
        className={`${SIZE_CLASSES[size]} rounded-full bg-surface`}
      />
    );
  }

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`${name} avatar`}
      className={`${SIZE_CLASSES[size]} border-divider items-center justify-center rounded-full border bg-accent/10`}
    >
      <Text className="text-sm font-semibold text-accent">{initials || '?'}</Text>
    </View>
  );
}
