import type { GeoPoint } from '@org/types';

export interface GeolocationProvider {
  getCurrentPosition(): Promise<GeoPoint>;
}

export interface GeolocationState {
  location: GeoPoint | null;
  isLocating: boolean;
  error: string | null;
}
