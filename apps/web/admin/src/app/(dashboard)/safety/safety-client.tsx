'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Chip, Tabs } from '@heroui/react';
import { AdminDataTable, MapPreview, appToast, type AdminDataTableColumn } from '@org/ui-web';
import type { AdminSafetyEventRow } from '../../../lib/admin-types';
import { adminApi } from '../../../lib/auth';

function safetyStatusColor(
  status: string,
): 'success' | 'warning' | 'danger' | 'accent' | 'default' {
  if (status === 'open') return 'danger';
  if (status === 'acknowledged') return 'warning';
  if (status === 'resolved') return 'success';
  return 'default';
}

export function AdminSafetyClient({
  initialEvents,
}: {
  initialEvents: AdminSafetyEventRow[] | null;
}) {
  const [events, setEvents] = useState<AdminSafetyEventRow[] | null>(initialEvents);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<AdminSafetyEventRow | null>(null);

  const loadEvents = useCallback(async () => {
    const data = await adminApi.get<AdminSafetyEventRow[]>('/admin/safety-events?limit=100');
    setEvents(data);
  }, []);

  useEffect(() => {
    if (initialEvents !== null) {
      setEvents(initialEvents);
      return;
    }
    void loadEvents().catch(() => {
      setEvents([]);
    });
  }, [initialEvents, loadEvents]);

  const handleUpdateStatus = useCallback(
    async (eventId: string, status: 'acknowledged' | 'resolved' | 'false_alarm') => {
      setBusyId(eventId);
      try {
        await adminApi.patch(`/admin/safety-events/${eventId}`, { status });
        appToast.success('Safety alert updated', `Alert marked as ${status.replace(/_/g, ' ')}.`);
        await loadEvents();
      } catch (err) {
        appToast.danger(
          'Update failed',
          err instanceof Error ? err.message : 'Unable to update safety alert.',
        );
      } finally {
        setBusyId(null);
      }
    },
    [loadEvents],
  );

  const filtered = useMemo(() => {
    if (!events) return null;
    const term = search.trim().toLowerCase();
    return events.filter((e) => {
      if (filter !== 'all' && e.status !== filter) return false;
      if (!term) return true;
      return [e.eventType, e.rideTripId, e.reportedByUserId, e.notes ?? '', e.status]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [events, filter, search]);

  const columns: AdminDataTableColumn<AdminSafetyEventRow>[] = useMemo(
    () => [
      {
        id: 'eventType',
        header: 'Event',
        allowsSorting: true,
        sortValue: (e) => e.eventType,
        cell: (e) => (
          <div className="flex flex-col">
            <span className="text-sm font-semibold uppercase text-foreground">
              {e.eventType.replace(/_/g, ' ')}
            </span>
            <span className="font-mono text-[11px] text-muted">Trip: {e.rideTripId}</span>
          </div>
        ),
      },
      {
        id: 'reportedByUserId',
        header: 'Reporter',
        cell: (e) => (
          <span className="font-mono text-xs text-muted">{e.reportedByUserId}</span>
        ),
      },
      {
        id: 'location',
        header: 'Location & Notes',
        cell: (e) => (
          <div className="flex flex-col gap-0.5">
            {e.latitude != null && e.longitude != null && (
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-foreground">
                  {e.latitude.toFixed(5)}, {e.longitude.toFixed(5)}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onPress={() => setSelectedEvent(e)}
                >
                  View Map
                </Button>
              </div>
            )}
            <span className="text-xs text-muted">{e.notes || 'No notes provided'}</span>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        allowsSorting: true,
        sortValue: (e) => e.status,
        cell: (e) => (
          <Chip size="sm" variant="soft" color={safetyStatusColor(e.status)}>
            <Chip.Label className="capitalize">{e.status.replace(/_/g, ' ')}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'createdAt',
        header: 'Reported At',
        allowsSorting: true,
        sortValue: (e) => new Date(e.createdAt).getTime(),
        cell: (e) => (
          <span className="text-xs text-muted">{new Date(e.createdAt).toLocaleString()}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: (e) => (
          <div className="flex flex-wrap gap-1.5">
            {e.status === 'open' && (
              <Button
                size="sm"
                variant="outline"
                isDisabled={busyId === e.id}
                onPress={() => void handleUpdateStatus(e.id, 'acknowledged')}
              >
                Acknowledge
              </Button>
            )}
            <Button
              size="sm"
              variant="primary"
              isDisabled={busyId === e.id || e.status === 'resolved'}
              onPress={() => void handleUpdateStatus(e.id, 'resolved')}
            >
              Resolve
            </Button>
            <Button
              size="sm"
              variant="danger-soft"
              isDisabled={busyId === e.id || e.status === 'false_alarm'}
              onPress={() => void handleUpdateStatus(e.id, 'false_alarm')}
            >
              False Alarm
            </Button>
          </div>
        ),
      },
    ],
    [busyId, handleUpdateStatus],
  );

  return (
    <div className="space-y-4">
      {selectedEvent && selectedEvent.latitude != null && selectedEvent.longitude != null ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-foreground">
              SOS Incident Pin · Trip {selectedEvent.rideTripId.slice(0, 8)}
            </span>
            <Button size="sm" variant="ghost" onPress={() => setSelectedEvent(null)}>
              Close Map
            </Button>
          </div>
          <MapPreview
            point={{ latitude: selectedEvent.latitude, longitude: selectedEvent.longitude }}
            label={`${selectedEvent.eventType.replace(/_/g, ' ').toUpperCase()} Alert`}
            statusLabel={selectedEvent.status.replace(/_/g, ' ')}
          />
        </div>
      ) : null}
      <AdminDataTable
      title="Ride Safety & SOS Alerts"
      description="Monitor and resolve emergency SOS triggers, route deviations, and rider/driver safety alerts."
      items={filtered}
      getRowKey={(e) => e.id}
      columns={columns}
      initialSortDescriptor={{ column: 'createdAt', direction: 'descending' }}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search trip ID, reporter, or notes..."
      emptyIcon="alert"
      emptyTitle="No safety alerts"
      emptyDescription="Emergency SOS and safety reports will appear here immediately."
      filterBar={
        <Tabs
          selectedKey={filter}
          onSelectionChange={(key) => setFilter(String(key))}
          aria-label="Filter safety events by status"
        >
          <Tabs.ListContainer>
            <Tabs.List>
              <Tabs.Tab id="all">
                All
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="open">
                Open
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="acknowledged">
                Acknowledged
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="resolved">
                Resolved
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="false_alarm">
                False Alarm
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      }
    />
    </div>
  );
}
