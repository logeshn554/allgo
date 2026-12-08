import type { GeoPoint } from '@org/types';
import { Button } from 'heroui-native/button';

export interface NavigateButtonProps {
  destination: GeoPoint;
  label?: string;
  onPress: (destination: GeoPoint) => void;
}

export function NavigateButton({
  destination,
  label = 'Navigate',
  onPress,
}: NavigateButtonProps) {
  return (
    <Button
      size="sm"
      variant="secondary"
      onPress={() => onPress(destination)}
    >
      {label}
    </Button>
  );
}
