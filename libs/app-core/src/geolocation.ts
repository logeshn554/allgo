import type { GeoPoint } from '@org/types';

export interface GeolocationProvider {
  getCurrentPosition(): Promise<GeoPoint>;
}

export interface GeolocationState {
  location: GeoPoint | null;
  isLocating: boolean;
  error: string | null;
}

export interface GeocodedLocation {
  latitude: number;
  longitude: number;
  displayName: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

interface NominatimAddress {
  house_number?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state?: string;
  postcode?: string;
  country?: string;
}

interface NominatimResult {
  lat?: string;
  lon?: string;
  display_name?: string;
  address?: NominatimAddress;
}

function parseNominatimResult(row?: NominatimResult | null): GeocodedLocation | null {
  if (!row) return null;
  const latitude = Number(row.lat);
  const longitude = Number(row.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  const addr = row.address;
  const streetParts = [addr?.house_number, addr?.road, addr?.neighbourhood, addr?.suburb].filter(
    Boolean,
  );
  const city =
    addr?.city || addr?.town || addr?.village || addr?.municipality || addr?.county || undefined;

  return {
    latitude,
    longitude,
    displayName: row.display_name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
    addressLine1: streetParts.length > 0 ? streetParts.join(', ') : undefined,
    city,
    state: addr?.state || undefined,
    postalCode: addr?.postcode || undefined,
    country: addr?.country || undefined,
  };
}

export function isValidGeoPoint(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0)
  );
}

export async function geocodeAddress(query: string): Promise<GeocodedLocation | null> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return null;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=${encodeURIComponent(trimmed)}`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as NominatimResult[];
    return parseNominatimResult(rows[0]);
  } catch {
    return null;
  }
}

export async function reverseGeocode(point: GeoPoint): Promise<GeocodedLocation | null> {
  if (!isValidGeoPoint(point.latitude, point.longitude)) return null;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${encodeURIComponent(String(point.latitude))}&lon=${encodeURIComponent(String(point.longitude))}`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) return null;
    const row = (await res.json()) as NominatimResult;
    return parseNominatimResult(row);
  } catch {
    return null;
  }
}

export async function resolveCoordinatesFromAddress(parts: {
  addressLine1?: string;
  city?: string;
  state?: string;
  postalCode?: string;
}): Promise<GeocodedLocation | null> {
  const full = [parts.addressLine1, parts.city, parts.state, parts.postalCode]
    .map((v) => v?.trim())
    .filter(Boolean)
    .join(', ');
  if (full) {
    const exact = await geocodeAddress(full);
    if (exact) return exact;
  }
  const cityState = [parts.city, parts.state]
    .map((v) => v?.trim())
    .filter(Boolean)
    .join(', ');
  if (cityState && cityState !== full) {
    const fallback = await geocodeAddress(cityState);
    if (fallback) return fallback;
  }
  if (parts.city?.trim() && parts.city.trim() !== cityState) {
    return geocodeAddress(parts.city.trim());
  }
  return null;
}

interface BrowserGeolocation {
  getCurrentPosition(
    success: (pos: { coords: { latitude: number; longitude: number } }) => void,
    error?: () => void,
    options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number },
  ): void;
}

export function getCurrentDevicePosition(timeoutMs = 10_000): Promise<GeoPoint | null> {
  return new Promise((resolve) => {
    const geo =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { geolocation?: BrowserGeolocation }).geolocation
        : undefined;
    if (!geo || typeof geo.getCurrentPosition !== 'function') {
      resolve(null);
      return;
    }
    geo.getCurrentPosition(
      (pos) => {
        const latitude = pos.coords.latitude;
        const longitude = pos.coords.longitude;
        if (isValidGeoPoint(latitude, longitude)) {
          resolve({ latitude, longitude });
        } else {
          resolve(null);
        }
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

export async function detectCurrentLocation(): Promise<GeocodedLocation | null> {
  const pos = await getCurrentDevicePosition();
  if (!pos) return null;
  const reversed = await reverseGeocode(pos);
  if (reversed) return reversed;
  return {
    latitude: pos.latitude,
    longitude: pos.longitude,
    displayName: `${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)}`,
  };
}

export async function searchAddressSuggestions(
  query: string,
  limit = 5,
): Promise<GeocodedLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=${Math.min(8, Math.max(1, limit))}&q=${encodeURIComponent(trimmed)}`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as NominatimResult[];
    return rows
      .map((row) => parseNominatimResult(row))
      .filter((item): item is GeocodedLocation => item !== null);
  } catch {
    return [];
  }
}
