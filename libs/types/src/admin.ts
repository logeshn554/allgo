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

export interface AuditLogSummary {
  id: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}
