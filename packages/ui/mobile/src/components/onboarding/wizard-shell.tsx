import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { StepperStep } from '@org/app-core';
import { Button } from 'heroui-native/button';
import { Stepper } from '../stepper';

export interface WizardShellProps {
  title: string;
  steps: StepperStep[];
  currentStep: number;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  isSubmitting?: boolean;
  children: ReactNode;
}

export function WizardShell({
  title,
  steps,
  currentStep,
  onBack,
  onNext,
  nextLabel = 'Continue',
  isSubmitting = false,
  children,
}: WizardShellProps) {
  return (
    <View className="flex-1 gap-4">
      <Text className="text-xl font-bold text-foreground">{title}</Text>
      <Stepper steps={steps} currentStep={currentStep} />
      <View className="flex-1">{children}</View>
      <View className="flex-row gap-3 pt-2">
        {onBack && currentStep > 0 ? (
          <Button variant="tertiary" onPress={onBack}>
            Back
          </Button>
        ) : null}
        {onNext ? (
          <Button isDisabled={isSubmitting} onPress={onNext} className="flex-1">
            {nextLabel}
          </Button>
        ) : null}
      </View>
    </View>
  );
}
