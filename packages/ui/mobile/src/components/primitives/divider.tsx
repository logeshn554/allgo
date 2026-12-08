import { View } from 'react-native';

export interface DividerProps {
  className?: string;
}

export function Divider({ className = '' }: DividerProps) {
  return <View className={`bg-divider h-px w-full ${className}`} />;
}
