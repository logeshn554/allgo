import { Text, View } from 'react-native';
import type { FileUploadProps, MobileFileAsset } from '@org/app-core';
import { Button } from 'heroui-native/button';

/**
 * Mobile document/image upload trigger card.
 */
export function FileUpload({
  label,
  accept,
  maxSizeMb,
  value,
  onUpload,
  isUploading = false,
}: FileUploadProps) {
  const handleSelectMockAsset = async () => {
    const asset: MobileFileAsset = {
      uri: value ?? 'file://document-upload',
      name: `${label.toLowerCase().replace(/\s+/g, '-')}.jpg`,
      type: accept ?? 'image/jpeg',
    };
    await onUpload(asset);
  };

  return (
    <View className="border-divider gap-2 rounded-2xl border border-dashed bg-surface p-4">
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
      <Text className="text-xs text-muted">
        {value ? `Uploaded: ${value}` : 'No file selected'}
        {maxSizeMb ? ` • Max ${maxSizeMb} MB` : ''}
      </Text>
      <View className="pt-1">
        <Button
          size="sm"
          variant="secondary"
          isDisabled={isUploading}
          onPress={handleSelectMockAsset}
        >
          {isUploading ? 'Uploading...' : value ? 'Replace File' : 'Upload File'}
        </Button>
      </View>
    </View>
  );
}
