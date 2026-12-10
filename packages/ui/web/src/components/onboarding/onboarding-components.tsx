'use client';

import { useRef, useState } from 'react';
import type {
  FileUploadProps,
  StepperProps,
  VerificationStatusBannerProps,
} from '@org/app-core';
import { Chip, Surface } from '@heroui/react';
import { cn } from '../../utils';
import { AppButton } from '../buttons/app-button';

export function Stepper({ steps, currentStep }: StepperProps) {
  return (
    <ol className="flex flex-wrap items-start gap-4" aria-label="Progress steps">
      {steps.map((step, index) => {
        const isCompleted = index < currentStep;
        const isCurrent = index === currentStep;
        return (
          <li key={step.id} className="flex min-w-[140px] flex-1 items-start gap-3">
            <span
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                isCompleted
                  ? 'border-success bg-success text-white'
                  : isCurrent
                    ? 'border-accent bg-accent text-accent-foreground'
                    : 'border-border bg-surface text-muted',
              )}
            >
              {isCompleted ? '✓' : index + 1}
            </span>
            <div className="min-w-0">
              <p
                className={cn(
                  'text-sm font-medium',
                  isCurrent || isCompleted ? 'text-foreground' : 'text-muted',
                )}
              >
                {step.label}
              </p>
              {step.description ? (
                <p className="text-xs text-muted">{step.description}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function FileUpload({
  label,
  accept,
  maxSizeMb = 10,
  value,
  onUpload,
  isUploading = false,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > maxSizeMb * 1024 * 1024) {
      setError(`File must be smaller than ${maxSizeMb} MB.`);
      return;
    }

    setError(null);
    await onUpload(file);
    event.target.value = '';
  };

  return (
    <Surface variant="default" className="space-y-2 rounded-2xl border border-dashed border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-foreground">{label}</p>
          <p className="text-xs text-muted">
            {value ? 'Uploaded' : `Max size ${maxSizeMb} MB`}
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={handleFileChange}
          className="hidden"
          aria-label={label}
        />

        <AppButton
          size="sm"
          variant={value ? 'secondary' : 'primary'}
          isLoading={isUploading}
          loadingText="Uploading..."
          onPress={() => inputRef.current?.click()}
        >
          {value ? 'Replace File' : 'Upload File'}
        </AppButton>
      </div>

      {value ? (
        <p className="truncate text-xs text-success">Current file: {value}</p>
      ) : null}
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </Surface>
  );
}

const VERIFICATION_COPY = {
  pending: {
    title: 'Verification Pending',
    description: 'Your documents are queued for review.',
    color: 'warning' as const,
  },
  under_review: {
    title: 'Under Review',
    description: 'Our team is currently reviewing your submission.',
    color: 'accent' as const,
  },
  approved: {
    title: 'Verified',
    description: 'Your account is verified and active.',
    color: 'success' as const,
  },
  rejected: {
    title: 'Verification Rejected',
    description: 'Please update your submission and try again.',
    color: 'danger' as const,
  },
  suspended: {
    title: 'Account Suspended',
    description: 'Access is temporarily restricted.',
    color: 'danger' as const,
  },
};

export function VerificationStatusBanner({
  status,
  reason,
  onAction,
  actionLabel = 'Update Documents',
}: VerificationStatusBannerProps) {
  const copy = VERIFICATION_COPY[status] ?? VERIFICATION_COPY.pending;

  return (
    <Surface
      variant="default"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-4"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Chip size="sm" color={copy.color} variant="soft">
            {copy.title}
          </Chip>
        </div>
        <p className="text-sm text-foreground">{reason || copy.description}</p>
      </div>

      {onAction ? (
        <AppButton size="sm" variant="primary" onPress={onAction}>
          {actionLabel}
        </AppButton>
      ) : null}
    </Surface>
  );
}
