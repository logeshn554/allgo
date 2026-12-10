import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import type { LocationPickerProps } from '@org/app-core';
import { Button } from 'heroui-native/button';
import { MapPreview } from './location/map-preview';

/**
 * Location input with address geocoding search, GPS action, and live map preview.
 */
export function LocationPicker({
  value,
  address,
  onChange,
  onUseCurrentLocation,
  isLocating = false,
}: LocationPickerProps) {
  const [query, setQuery] = useState(address ?? '');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (address !== undefined && address !== query) {
      setQuery(address);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  const handleGeocodeSearch = async () => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setSearchError('Enter at least 3 characters to search');
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`,
        { headers: { 'User-Agent': 'AllGoMobile/1.0' } },
      );
      if (!res.ok) {
        setSearchError('Location search unavailable right now');
        return;
      }
      const rows = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
      }>;
      const lat = Number(rows[0]?.lat);
      const lng = Number(rows[0]?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        setSearchError('No matching place found. Try a more specific address.');
        return;
      }
      const resolvedLabel = rows[0]?.display_name || trimmed;
      setQuery(resolvedLabel);
      onChange({ latitude: lat, longitude: lng }, resolvedLabel);
    } catch {
      setSearchError('Unable to reach geocoding service');
    } finally {
      setSearching(false);
    }
  };

  return (
    <View className="border-border gap-3 rounded-2xl border bg-surface p-3.5 shadow-sm">
      <View className="flex-row items-center gap-2">
        <TextInput
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setSearchError(null);
            if (value) {
              onChange(value, text);
            }
          }}
          placeholder="Search street, landmark, or city"
          returnKeyType="search"
          onSubmitEditing={() => void handleGeocodeSearch()}
          className="border-border flex-1 rounded-xl border bg-background px-3 py-2.5 text-sm text-foreground"
        />
        <Button
          size="sm"
          variant="secondary"
          isDisabled={searching || query.trim().length < 3}
          onPress={() => void handleGeocodeSearch()}
        >
          {searching ? '...' : 'Find'}
        </Button>
      </View>

      {searchError ? <Text className="text-xs text-danger">{searchError}</Text> : null}

      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-xs text-muted" numberOfLines={1}>
          {value
            ? `Pinned: ${value.latitude.toFixed(4)}, ${value.longitude.toFixed(4)}`
            : 'No GPS pin selected yet'}
        </Text>
        <Button size="sm" variant="tertiary" isDisabled={isLocating} onPress={onUseCurrentLocation}>
          {isLocating ? 'Locating...' : 'Use Current GPS'}
        </Button>
      </View>

      {value ? (
        <MapPreview point={value} label={query.trim() || 'Selected Pin'} compact />
      ) : null}
    </View>
  );
}
