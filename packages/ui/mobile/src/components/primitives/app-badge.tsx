import { Text, View } from 'react-native';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface AppBadgeProps {
  label: string;
  tone?: BadgeTone;
}

const TONE_CLASSES: Record<BadgeTone, { container: string; text: string }> = {
  neutral: { container: 'bg-surface border-divider', text: 'text-muted' },
  info: { container: 'bg-accent/10 border-accent/30', text: 'text-accent' },
  success: { container: 'bg-success/10 border-success/30', text: 'text-success' },
  warning: { container: 'bg-warning/10 border-warning/30', text: 'text-warning' },
  danger: { container: 'bg-danger/10 border-danger/30', text: 'text-danger' },
};

export function AppBadge({ label, tone = 'neutral' }: AppBadgeProps) {
  const styles = TONE_CLASSES[tone];
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={label}
      className={`self-start rounded-full border px-2.5 py-0.5 ${styles.container}`}
    >
      <Text className={`text-xs font-medium ${styles.text}`}>{label}</Text>
    </View>
  );
}
