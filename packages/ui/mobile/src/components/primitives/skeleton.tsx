import { View } from 'react-native';

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = 'h-4 w-full' }: SkeletonProps) {
  return <View className={`bg-divider/50 rounded-lg ${className}`} />;
}

export function SkeletonCard() {
  return (
    <View className="border-border gap-2.5 rounded-3xl border bg-surface shadow-sm p-4">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-3 w-1/2" />
      <Skeleton className="h-3 w-1/3" />
    </View>
  );
}
