import { Modal, Text, View } from 'react-native';
import { Button } from 'heroui-native/button';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/50 p-6">
        <View className="border-divider w-full max-w-sm gap-4 rounded-2xl border bg-background p-5">
          <View className="gap-1">
            <Text className="text-base font-semibold text-foreground">{title}</Text>
            {description ? <Text className="text-sm text-muted">{description}</Text> : null}
          </View>
          <View className="flex-row justify-end gap-2">
            <Button size="sm" variant="tertiary" onPress={onCancel}>
              {cancelLabel}
            </Button>
            <Button
              size="sm"
              variant={destructive ? 'danger' : 'primary'}
              onPress={onConfirm}
            >
              {confirmLabel}
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}
