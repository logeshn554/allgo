'use client';

import { useState } from 'react';
import { Button, Chip } from '@heroui/react';
import { appToast } from '@org/ui-web';
import { driverApi } from '../../../lib/auth';

interface DeliveryStopRow {
  id: string;
  sequence: number;
  stopType: string;
  address: string;
  status: string;
}

export function DriverStopsChecklist({
  jobId,
  onCompleted,
}: {
  jobId: string;
  onCompleted: () => Promise<void>;
}) {
  const [stops, setStops] = useState<DeliveryStopRow[] | null>(null);
  const [loading, setLoading] = useState(false);

  const loadStops = async () => {
    setLoading(true);
    try {
      const list = await driverApi.get<DeliveryStopRow[]>(`/partners/deliveries/${jobId}/stops`);
      setStops(Array.isArray(list) ? list : []);
    } catch (err) {
      appToast.danger('Stops unavailable', err instanceof Error ? err.message : 'Unable to load stops');
    } finally {
      setLoading(false);
    }
  };

  if (stops === null) {
    return (
      <Button size="sm" variant="ghost" isDisabled={loading} onPress={() => void loadStops()}>
        {loading ? 'Loading stops...' : 'View Route Stops'}
      </Button>
    );
  }

  if (stops.length === 0) {
    return <p className="text-[11px] text-muted">Single-stop direct delivery.</p>;
  }

  return (
    <div className="space-y-2 rounded-xl border border-border bg-surface-secondary p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">
          Multi-Stop Bundle Checklist ({stops.length} stops)
        </span>
        <Button size="sm" variant="ghost" onPress={() => setStops(null)}>
          Hide
        </Button>
      </div>
      <div className="divide-y divide-separator">
        {stops.map((stop) => (
          <div key={stop.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Chip size="sm" variant="soft" color={stop.status === 'completed' ? 'success' : 'accent'}>
                  #{stop.sequence} {stop.stopType.toUpperCase()}
                </Chip>
                <span className="text-xs font-medium text-foreground">{stop.address}</span>
              </div>
            </div>
            {stop.status !== 'completed' ? (
              <Button
                size="sm"
                variant="primary"
                onPress={async () => {
                  try {
                    await driverApi.post(`/partners/deliveries/${jobId}/stops/${stop.id}/complete`, {});
                    appToast.success('Stop completed', `Stop #${stop.sequence} marked complete.`);
                    await loadStops();
                    await onCompleted();
                  } catch (err) {
                    appToast.danger('Update failed', err instanceof Error ? err.message : 'Unable to complete stop');
                  }
                }}
              >
                Complete Stop
              </Button>
            ) : (
              <span className="text-[11px] font-semibold text-success">Done</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
