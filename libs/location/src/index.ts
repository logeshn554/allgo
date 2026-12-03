import type { GeoPoint } from '@org/types';
import { haversineDistanceKm } from '@org/utils';

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export function getBoundingBox(center: GeoPoint, radiusKm: number): BoundingBox {
  const latDelta = radiusKm / 111.32;
  const cosLat = Math.cos((center.latitude * Math.PI) / 180);
  const lonDelta = radiusKm / (111.32 * Math.max(0.01, Math.abs(cosLat)));

  return {
    minLat: Math.max(-90, center.latitude - latDelta),
    maxLat: Math.min(90, center.latitude + latDelta),
    minLon: Math.max(-180, center.longitude - lonDelta),
    maxLon: Math.min(180, center.longitude + lonDelta),
  };
}

export function isWithinServiceRadius(
  origin: GeoPoint,
  target: GeoPoint,
  serviceRadiusKm: number,
): boolean {
  return haversineDistanceKm(origin, target) <= serviceRadiusKm;
}

export function estimateTravelMinutes(distanceKm: number, averageSpeedKmh = 25): number {
  if (distanceKm <= 0) return 1;
  return Math.max(2, Math.ceil((distanceKm / averageSpeedKmh) * 60));
}

export function calculateRoadAdjustedDistanceKm(
  origin: GeoPoint,
  destination: GeoPoint,
  roadFactor = 1.25,
): number {
  const straight = haversineDistanceKm(origin, destination);
  return Math.round(straight * roadFactor * 100) / 100;
}
