'use client';

import { useState, type FormEvent } from 'react';
import { Button, Form, Label, Modal, TextArea, TextField } from '@heroui/react';
import { AdminIcon, AppButton, AppInput, AppSelect } from '@org/ui-web';

const BAN_DURATION_OPTIONS = [
  { value: 'permanent', label: 'Permanent (until reactivated)' },
  { value: '3600', label: '1 Hour' },
  { value: '86400', label: '24 Hours (1 Day)' },
  { value: '604800', label: '7 Days' },
  { value: '2592000', label: '30 Days' },
  { value: 'custom', label: 'Custom Duration (Hours)' },
];

export interface SuspendUserModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  targetLabel: string;
  onConfirm: (payload: { reason: string; banExpiresInSeconds: number | null }) => Promise<void>;
}

export function SuspendUserModal({
  isOpen,
  onOpenChange,
  targetLabel,
  onConfirm,
}: SuspendUserModalProps) {
  const [reason, setReason] = useState('');
  const [durationPreset, setDurationPreset] = useState('604800');
  const [customHours, setCustomHours] = useState('48');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      let banExpiresInSeconds: number | null = null;
      if (durationPreset === 'custom') {
        const hours = Number(customHours);
        if (Number.isFinite(hours) && hours > 0) {
          banExpiresInSeconds = Math.round(hours * 3600);
        }
      } else if (durationPreset !== 'permanent') {
        banExpiresInSeconds = Number(durationPreset);
      }

      await onConfirm({
        reason: reason.trim() || 'Suspended by administrator',
        banExpiresInSeconds,
      });
      setReason('');
      setDurationPreset('604800');
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Backdrop>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-md">
            <Modal.CloseTrigger />
            <Modal.Header className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-danger/12 text-danger">
                <AdminIcon name="ban" />
              </span>
              <Modal.Heading>Suspend {targetLabel}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <Form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
                <TextField
                  name="banReason"
                  isRequired
                  value={reason}
                  onChange={setReason}
                  className="flex flex-col gap-1.5"
                >
                  <Label className="text-sm font-medium text-foreground">Suspension Reason</Label>
                  <TextArea
                    variant="secondary"
                    rows={3}
                    placeholder="Explain why this account is being suspended..."
                  />
                </TextField>

                <AppSelect
                  label="Ban Duration"
                  value={durationPreset}
                  onChange={setDurationPreset}
                  options={BAN_DURATION_OPTIONS}
                />

                {durationPreset === 'custom' ? (
                  <AppInput
                    name="customHours"
                    type="number"
                    label="Custom Hours"
                    placeholder="48"
                    isRequired
                    value={customHours}
                    onChange={setCustomHours}
                  />
                ) : null}

                <p className="text-xs text-muted">
                  Suspending revokes all active sessions immediately until the ban expires or is
                  manually lifted.
                </p>

                <div className="mt-1 flex justify-end gap-2">
                  <Button type="button" variant="outline" onPress={() => onOpenChange(false)}>
                    Cancel
                  </Button>
                  <AppButton type="submit" variant="danger" isPending={submitting}>
                    <AdminIcon name="ban" />
                    Confirm Suspend
                  </AppButton>
                </div>
              </Form>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
