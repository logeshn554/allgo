import { useMemo, useState } from 'react';
import { Image, Linking, Platform, Pressable, Text, View } from 'react-native';
import type { GeoPoint } from '@org/types';

export interface MapPreviewProps {
  point: GeoPoint | null;
  label?: string;
  secondaryPoint?: GeoPoint | null;
  secondaryLabel?: string;
  statusLabel?: string | null;
  etaMinutes?: number | null;
  height?: number;
  compact?: boolean;
  onOpenExternalMaps?: (point: GeoPoint, label: string) => void;
}

const TILE_SIZE = 256;

function latLngToTileCoords(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const xFloat = ((lng + 180) / 360) * n;
  const yFloat =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const tileX = Math.floor(xFloat);
  const tileY = Math.floor(yFloat);
  const offsetX = (xFloat - tileX) * TILE_SIZE;
  const offsetY = (yFloat - tileY) * TILE_SIZE;
  return { tileX, tileY, offsetX, offsetY, maxTile: n };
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

function openNativeMaps(point: GeoPoint, label: string, origin?: GeoPoint | null) {
  const dest = `${point.latitude},${point.longitude}`;
  const encodedLabel = encodeURIComponent(label);
  const url = origin
    ? `https://www.google.com/maps/dir/?api=1&origin=${origin.latitude},${origin.longitude}&destination=${dest}&travelmode=driving`
    : Platform.OS === 'ios'
      ? `maps:0,0?q=${encodedLabel}@${dest}`
      : `geo:${dest}?q=${dest}(${encodedLabel})`;
  void Linking.openURL(url).catch(() => {
    void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${dest}`);
  });
}

export function MapPreview({
  point,
  label = 'Map Preview',
  secondaryPoint = null,
  secondaryLabel = 'Destination',
  statusLabel = null,
  etaMinutes = null,
  height,
  compact = false,
  onOpenExternalMaps,
}: MapPreviewProps) {
  const [zoom, setZoom] = useState(compact ? 14 : 15);
  const [tileFailed, setTileFailed] = useState(false);

  const mapHeight = height ?? (compact ? 156 : 228);

  const distanceKm = useMemo(() => {
    if (!point || !secondaryPoint) return null;
    return haversineKm(point, secondaryPoint);
  }, [point, secondaryPoint]);

  const computedEta = useMemo(() => {
    if (typeof etaMinutes === 'number') return etaMinutes;
    if (distanceKm === null) return null;
    return Math.max(3, Math.round((distanceKm / 24) * 60));
  }, [etaMinutes, distanceKm]);

  const tileGrid = useMemo(() => {
    if (!point) return null;
    const centerLat = secondaryPoint
      ? (point.latitude + secondaryPoint.latitude) / 2
      : point.latitude;
    const centerLng = secondaryPoint
      ? (point.longitude + secondaryPoint.longitude) / 2
      : point.longitude;
    const { tileX, tileY, maxTile } = latLngToTileCoords(centerLat, centerLng, zoom);
    const tiles: Array<{ key: string; url: string; row: number; col: number }> = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const tx = ((tileX + dx) % maxTile + maxTile) % maxTile;
        const ty = Math.max(0, Math.min(maxTile - 1, tileY + dy));
        tiles.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`,
          row: dy + 1,
          col: dx + 1,
        });
      }
    }
    return tiles;
  }, [point, secondaryPoint, zoom]);

  if (!point) {
    return (
      <View
        style={{ height: mapHeight }}
        className="border-border items-center justify-center gap-1.5 rounded-3xl border bg-surface p-4"
      >
        <View className="h-10 w-10 items-center justify-center rounded-full bg-default">
          <Text className="text-base font-bold text-muted">◎</Text>
        </View>
        <Text className="text-sm font-semibold text-foreground">{label}</Text>
        <Text className="text-xs text-muted">Select a location to preview on the map</Text>
      </View>
    );
  }

  return (
    <View className="border-border overflow-hidden rounded-3xl border bg-surface shadow-sm">
      {/* Live OpenStreetMap Tile Canvas */}
      <View style={{ height: mapHeight }} className="relative w-full overflow-hidden bg-default">
        {tileGrid && !tileFailed ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              width: TILE_SIZE * 3,
              height: TILE_SIZE * 3,
              left: '50%',
              top: '50%',
              marginLeft: -(TILE_SIZE * 1.5),
              marginTop: -(TILE_SIZE * 1.5),
              flexDirection: 'row',
              flexWrap: 'wrap',
            }}
          >
            {tileGrid.map((tile) => (
              <Image
                key={tile.key}
                source={{
                  uri: tile.url,
                  headers: { 'User-Agent': 'AllGoMobile/1.0' },
                }}
                onError={() => setTileFailed(true)}
                style={{ width: TILE_SIZE, height: TILE_SIZE }}
              />
            ))}
          </View>
        ) : (
          <View className="flex-1 items-center justify-center bg-surface">
            <Text className="text-xs font-medium text-muted">
              Map tiles unavailable offline — GPS coordinates active
            </Text>
          </View>
        )}

        {/* Top-Left Status & Label Pill */}
        <View className="absolute left-3 top-3 flex-row items-center gap-1.5 rounded-full bg-surface/95 px-3 py-1.5 shadow-sm">
          <View className="h-2 w-2 rounded-full bg-accent" />
          <Text className="max-w-[190px] text-xs font-semibold text-foreground" numberOfLines={1}>
            {label}
          </Text>
          {statusLabel ? (
            <Text className="text-[11px] font-medium text-accent">· {statusLabel}</Text>
          ) : null}
        </View>

        {/* Top-Right Zoom Controls */}
        <View className="absolute right-3 top-3 gap-1">
          <Pressable
            accessibilityLabel="Zoom in map"
            onPress={() => setZoom((z) => Math.min(18, z + 1))}
            className="h-8 w-8 items-center justify-center rounded-full bg-surface/95 shadow-sm"
          >
            <Text className="text-base font-bold text-foreground">+</Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Zoom out map"
            onPress={() => setZoom((z) => Math.max(10, z - 1))}
            className="h-8 w-8 items-center justify-center rounded-full bg-surface/95 shadow-sm"
          >
            <Text className="text-base font-bold text-foreground">−</Text>
          </Pressable>
        </View>

        {/* Center Marker Pin */}
        <View
          pointerEvents="none"
          className="absolute inset-0 items-center justify-center"
        >
          <View className="items-center">
            <View className="h-9 w-9 items-center justify-center rounded-full border-2 border-surface bg-accent shadow-md">
              <View className="h-2.5 w-2.5 rounded-full bg-surface" />
            </View>
            <View className="h-2 w-2 -mt-1 rotate-45 bg-accent" />
          </View>
        </View>

        {/* Bottom-Right Open Maps CTA */}
        <Pressable
          onPress={() => {
            if (onOpenExternalMaps) {
              onOpenExternalMaps(secondaryPoint ?? point, secondaryPoint ? secondaryLabel : label);
            } else {
              openNativeMaps(
                secondaryPoint ?? point,
                secondaryPoint ? secondaryLabel : label,
                secondaryPoint ? point : null,
              );
            }
          }}
          className="absolute bottom-3 right-3 rounded-full bg-accent px-3.5 py-1.5 shadow-sm"
        >
          <Text className="text-xs font-semibold text-accent-foreground">
            {secondaryPoint ? 'Directions ↗' : 'Open Maps ↗'}
          </Text>
        </Pressable>

        {/* Bottom-Left Distance / ETA Pill */}
        {distanceKm !== null ? (
          <View className="absolute bottom-3 left-3 rounded-full bg-surface/95 px-3 py-1.5 shadow-sm">
            <Text className="text-xs font-semibold text-foreground">
              {distanceKm.toFixed(1)} km{computedEta ? ` · ~${computedEta} min` : ''}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Footer Metadata Bar */}
      <View className="border-border flex-row items-center justify-between gap-2 border-t bg-surface px-3.5 py-2.5">
        <View className="min-w-0 flex-1">
          <Text className="text-[11px] font-medium text-muted" numberOfLines={1}>
            {secondaryPoint
              ? `${label} → ${secondaryLabel}`
              : `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`}
          </Text>
        </View>
        <Text className="text-[10px] text-muted">© OpenStreetMap</Text>
      </View>
    </View>
  );
}
