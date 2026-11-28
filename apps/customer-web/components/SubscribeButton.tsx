'use client';

import { useCustomerSession } from '@/components/CustomerSessionContext';
import { customerApi } from '@/lib/api';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  toast,
} from '@allgo/ui';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export type NotificationLevel = 'ALL' | 'OFFERS' | 'NONE';

interface SubscribeButtonProps {
  targetType: 'MERCHANT' | 'OUTLET';
  targetId: string;
  channelName?: string;
  initialSubscribed?: boolean;
  initialNotificationLevel?: NotificationLevel;
  initialSubscriberCount?: number;
  size?: 'sm' | 'default';
  showCount?: boolean;
  onSubscriptionChange?: (state: {
    isSubscribed: boolean;
    notificationLevel: NotificationLevel;
    subscriberCount: number;
  }) => void;
}

export function formatSubscriberCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.max(0, count));
}

export function SubscribeButton({
  targetType,
  targetId,
  channelName,
  initialSubscribed = false,
  initialNotificationLevel = 'ALL',
  initialSubscriberCount = 0,
  size = 'default',
  showCount = true,
  onSubscriptionChange,
}: SubscribeButtonProps) {
  const session = useCustomerSession();
  const router = useRouter();
  const [isSubscribed, setIsSubscribed] = useState(initialSubscribed);
  const [notificationLevel, setNotificationLevel] =
    useState<NotificationLevel>(initialNotificationLevel);
  const [subscriberCount, setSubscriberCount] = useState(initialSubscriberCount);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setIsSubscribed(initialSubscribed);
  }, [initialSubscribed]);

  useEffect(() => {
    setNotificationLevel(initialNotificationLevel);
  }, [initialNotificationLevel]);

  useEffect(() => {
    setSubscriberCount(initialSubscriberCount);
  }, [initialSubscriberCount]);

  const handleSubscribe = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!session?.user?.id) {
      toast.add({
        title: 'Sign in to subscribe',
        description: 'Subscribe to follow stores & brands and get relevant updates.',
        type: 'info',
        timeout: 3000,
      });
      router.push('/login');
      return;
    }

    setBusy(true);
    try {
      const res = await customerApi.subscribeToChannel({
        targetType,
        targetId,
        notificationLevel: 'ALL',
      });
      const nextCount =
        typeof res?.subscriberCount === 'number' ? res.subscriberCount : subscriberCount + 1;
      setIsSubscribed(true);
      setNotificationLevel('ALL');
      setSubscriberCount(nextCount);
      onSubscriptionChange?.({
        isSubscribed: true,
        notificationLevel: 'ALL',
        subscriberCount: nextCount,
      });
      toast.add({
        title: `Subscribed${channelName ? ` to ${channelName}` : ''}`,
        description: 'New items and offers will appear in your Subscriptions feed.',
        type: 'success',
        timeout: 2500,
      });
    } catch (err: any) {
      toast.add({
        title: 'Could not subscribe',
        description: err?.message || 'Please try again.',
        type: 'error',
        timeout: 3000,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateNotification = async (level: NotificationLevel) => {
    setBusy(true);
    try {
      await customerApi.updateSubscriptionNotifications(targetId, level);
      setNotificationLevel(level);
      onSubscriptionChange?.({
        isSubscribed: true,
        notificationLevel: level,
        subscriberCount,
      });
      const label =
        level === 'ALL'
          ? 'All updates & offers'
          : level === 'OFFERS'
            ? 'Offers & deals only'
            : 'Notifications muted';
      toast.add({ title: label, type: 'info', timeout: 2000 });
    } catch (err: any) {
      toast.add({
        title: 'Could not update notifications',
        description: err?.message || 'Please try again.',
        type: 'error',
        timeout: 3000,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    setBusy(true);
    try {
      const res = await customerApi.unsubscribeFromChannel(targetId);
      const nextCount =
        typeof res?.subscriberCount === 'number'
          ? res.subscriberCount
          : Math.max(0, subscriberCount - 1);
      setIsSubscribed(false);
      setNotificationLevel('NONE');
      setSubscriberCount(nextCount);
      onSubscriptionChange?.({
        isSubscribed: false,
        notificationLevel: 'NONE',
        subscriberCount: nextCount,
      });
      toast.add({
        title: `Unsubscribed${channelName ? ` from ${channelName}` : ''}`,
        type: 'info',
        timeout: 2000,
      });
    } catch (err: any) {
      toast.add({
        title: 'Could not unsubscribe',
        description: err?.message || 'Please try again.',
        type: 'error',
        timeout: 3000,
      });
    } finally {
      setBusy(false);
    }
  };

  const bellIcon = notificationLevel === 'ALL' ? '🔔' : notificationLevel === 'OFFERS' ? '🏷️' : '🔕';

  if (!isSubscribed) {
    return (
      <Button
        type="button"
        size={size}
        disabled={busy}
        onClick={handleSubscribe}
        className="rounded-full font-semibold"
      >
        {busy ? 'Subscribing...' : 'Subscribe'}
        {showCount && subscriberCount > 0 && (
          <span className="ml-1.5 opacity-80">· {formatSubscriberCount(subscriberCount)}</span>
        )}
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="secondary"
            size={size}
            disabled={busy}
            onClick={(e) => e.stopPropagation()}
            className="rounded-full font-semibold"
          >
            <span className="mr-1.5 text-xs">{bellIcon}</span>
            Subscribed
            {showCount && subscriberCount > 0 && (
              <span className="ml-1.5 text-xs text-muted-foreground">
                · {formatSubscriberCount(subscriberCount)}
              </span>
            )}
          </Button>
        }
      />
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={() => handleUpdateNotification('ALL')}>
          🔔 All updates & new items {notificationLevel === 'ALL' ? '✓' : ''}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleUpdateNotification('OFFERS')}>
          🏷️ Offers & deals only {notificationLevel === 'OFFERS' ? '✓' : ''}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleUpdateNotification('NONE')}>
          🔕 Mute notifications {notificationLevel === 'NONE' ? '✓' : ''}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleUnsubscribe}
          className="text-destructive focus:text-destructive"
        >
          Unsubscribe
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
