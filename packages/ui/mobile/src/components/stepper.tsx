import { Text, View } from 'react-native';
import type { StepperProps } from '@org/app-core';

/**
 * Multi-step onboarding progress indicator.
 */
export function Stepper({ steps, currentStep }: StepperProps) {
  return (
    <View className="border-border gap-3 rounded-3xl border bg-surface shadow-sm p-4">
      {steps.map((step, index) => {
        const isCompleted = index < currentStep;
        const isCurrent = index === currentStep;
        const badgeClass = isCurrent ? 'bg-accent' : isCompleted ? 'bg-success' : 'bg-divider';

        return (
          <View key={step.id} className="flex-row items-start gap-3">
            <View className={`h-6 w-6 items-center justify-center rounded-full ${badgeClass}`}>
              <Text className="text-xs font-semibold text-white">{index + 1}</Text>
            </View>
            <View className="flex-1 gap-0.5">
              <Text
                className={`text-sm ${
                  isCurrent ? 'font-semibold text-foreground' : 'font-medium text-muted'
                }`}
              >
                {step.label}
              </Text>
              {step.description ? (
                <Text className="text-xs text-muted">{step.description}</Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
