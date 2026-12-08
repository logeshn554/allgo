import { View } from 'react-native';
import type { FileUploadProps } from '@org/app-core';
import type { VerificationStatus } from '@org/constants';
import { FileUpload } from '../file-upload';
import { StatusBadge } from '../primitives/status-badge';

export interface DocumentUploadCardProps extends FileUploadProps {
  status?: VerificationStatus;
}

export function DocumentUploadCard({
  status,
  ...uploadProps
}: DocumentUploadCardProps) {
  return (
    <View className="gap-2">
      {status ? <StatusBadge kind="verification" status={status} /> : null}
      <FileUpload {...uploadProps} />
    </View>
  );
}
