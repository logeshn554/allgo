'use client';

import { useMemo, useState } from 'react';
import type { GeoPoint } from '@org/types';
import { Button, Chip, Surface } from '@heroui/react';
import { cn } from '../../utils';

export interface WebMapPreviewProps {
  point: GeoPoint | null;
  label?: string;
  secondaryPoint?: GeoPoint | null;
  secondaryLabel?: string;
  statusLabel?: string | null;
  etaMinutes?: number | null;
  heightClassName?: string;
  compact?: boolean;
  className?: string;
}

function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLng = ((b.longitude - a.longitude) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.latitude * Math.PI) / 180) *
      Math.cos((b.latitude * Math.PI) / 180) *
      sinLng *
      sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function MapPreview({
  point,
  label = 'Map Preview',
  secondaryPoint = null,
  secondaryLabel = 'Destination',
  statusLabel = null,
  etaMinutes = null,
  heightClassName,
  compact = false,
  className,
}: WebMapPreviewProps) {
  const [zoomDelta, setZoomDelta] = useState(0);

  const distanceKm = useMemo(() => {
    if (!point || !secondaryPoint) return null;
    return haversineKm(point, secondaryPoint);
  }, [point, secondaryPoint]);

  const computedEta = useMemo(() => {
    if (typeof etaMinutes === 'number') return etaMinutes;
    if (distanceKm === null) return null;
    return Math.max(3, Math.round((distanceKm / 24) * 60));
  }, [etaMinutes, distanceKm]);

  const embedUrl = useMemo(() => {
    if (!point) return null;
    const baseSpan = compact ? 0.012 : 0.016;
    const scale = Math.pow(0.65, zoomDelta);
    let minLat = point.latitude;
    let maxLat = point.latitude;
    let minLng = point.longitude;
    let maxLng = point.longitude;

    if (secondaryPoint) {
      minLat = Math.min(minLat, secondaryPoint.latitude);
      maxLat = Math.max(maxLat, secondaryPoint.latitude);
      minLng = Math.min(minLng, secondaryPoint.longitude);
      maxLng = Math.max(maxLng, secondaryPoint.longitude);
    }

    const latPad = Math.max(baseSpan, (maxLat - minLat) * 0.45) * scale;
    const lngPad = Math.max(baseSpan * 1.4, (maxLng - minLng) * 0.45) * scale;

    const bbox = [
      (minLng - lngPad).toFixed(6),
      (minLat - latPad).toFixed(6),
      (maxLng + lngPad).toFixed(6),
      (maxLat + latPad).toFixed(6),
    ].join(',');

    return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
      bbox,
    )}&layer=mapnik&marker=${point.latitude.toFixed(6)}%2C${point.longitude.toFixed(6)}`;
  }, [point, secondaryPoint, compact, zoomDelta]);

  const externalMapsUrl = useMemo(() => {
    if (!point) return '#';
    if (secondaryPoint) {
      return `https://www.google.com/maps/dir/?api=1&origin=${point.latitude},${point.longitude}&destination=${secondaryPoint.latitude},${secondaryPoint.longitude}&travelmode=driving`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${point.latitude},${point.longitude}`;
  }, [point, secondaryPoint]);

  if (!point || !embedUrl) {
    return (
      <Surface
        variant="default"
        className={cn(
          'flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface p-6 text-center',
          heightClassName ?? (compact ? 'h-40' : 'h-56'),
          className,
        )}
      >
        <span className="text-sm font-semibold text-foreground">{label}</span>
        <span className="text-xs text-muted">Select a location to view it on the map.</span>
      </Surface>
    );
  }

  return (
    <Surface
      variant="default"
      className={cn(
        'overflow-hidden rounded-2xl border border-border bg-surface shadow-surface',
        className,
      )}
    >
      {/* Header HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
          <span className="truncate text-xs font-semibold text-foreground">{label}</span>
          {statusLabel ? (
            <Chip size="sm" variant="soft" color="accent">
              <Chip.Label className="capitalize">{statusLabel}</Chip.Label>
            </Chip>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          {distanceKm !== null ? (
            <Chip size="sm" variant="soft" color="default">
              <Chip.Label className="tabular-nums">
                {distanceKm.toFixed(1)} km{computedEta ? ` · ~${computedEta} min` : ''}
              </Chip.Label>
            </Chip>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            isIconOnly
            aria-label="Zoom in map"
            onPress={() => setZoomDelta((d) => Math.min(4, d + 1))}
          >
            +
          </Button>
          <Button
            size="sm"
            variant="outline"
            isIconOnly
            aria-label="Zoom out map"
            onPress={() => setZoomDelta((d) => Math.max(-3, d - 1))}
          >
            −
          </Button>
        </div>
      </div>

      {/* Live OpenStreetMap Embed */}
      <div className={cn('relative w-full bg-default', heightClassName ?? (compact ? 'h-44' : 'h-64'))}>
        <iframe
          title={label}
          src={embedUrl}
          className="h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>

      {/* Footer Coordinates + Directions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-3.5 py-2">
        <span className="truncate font-mono text-[11px] text-muted">
          {secondaryPoint
            ? `${label} → ${secondaryLabel}`
            : `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`}
        </span>
        <a
          href={externalMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-accent hover:underline"
        >
          {secondaryPoint ? 'Open Directions ↗' : 'Open in Google Maps ↗'}
        </a>
      </div>
    </Surface>
  );
}
