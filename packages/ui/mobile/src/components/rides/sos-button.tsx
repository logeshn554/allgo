import { Button } from 'heroui-native/button';

export interface SosButtonProps {
  onPress: () => void;
  label?: string;
}

export function SosButton({ onPress, label = 'SOS Emergency' }: SosButtonProps) {
  return (
    <Button variant="danger" onPress={onPress}>
      {label}
    </Button>
  );
}
