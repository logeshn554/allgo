import type { NotificationChannel } from '@org/constants';

export interface NotificationDispatchRequest {
  userId?: string;
  channel: NotificationChannel;
  templateKey: string;
  recipient: string;
  title?: string;
  body: string;
  metadata?: Record<string, unknown>;
}
