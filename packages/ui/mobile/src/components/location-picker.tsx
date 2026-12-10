import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  reverseGeocode,
  searchAddressSuggestions,
  type GeocodedLocation,
  type LocationPickerProps,
} from '@org/app-core';
import { Button } from 'heroui-native/button';
import { MapPreview } from './location/map-preview';

/**
 * Interactive location picker with multi-result Nominatim autocomplete,
 * GPS detection, map pin fine-tuning, and live MapPreview.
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
  const [suggestions, setSuggestions] = useState<GeocodedLocation[]>([]);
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
      const results = await searchAddressSuggestions(trimmed, 5);
      if (results.length === 0) {
        setSearchError('No matching place found. Try a more specific address.');
        setSuggestions([]);
        return;
      }
      setSuggestions(results);
      const first = results[0];
      setQuery(first.displayName);
      onChange({ latitude: first.latitude, longitude: first.longitude }, first.displayName);
    } catch {
      setSearchError('Unable to reach geocoding service');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSuggestion = (item: GeocodedLocation) => {
    setQuery(item.displayName);
    setSuggestions([]);
    setSearchError(null);
    onChange({ latitude: item.latitude, longitude: item.longitude }, item.displayName);
  };

  const handleNudgePin = async (dLat: number, dLng: number) => {
    if (!value) return;
    const nextPoint = {
      latitude: Number((value.latitude + dLat).toFixed(6)),
      longitude: Number((value.longitude + dLng).toFixed(6)),
    };
    onChange(nextPoint, query.trim() || 'Pinned Location');
    const rev = await reverseGeocode(nextPoint);
    if (rev) {
      setQuery(rev.displayName);
      onChange(nextPoint, rev.displayName);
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

      {suggestions.length > 1 ? (
        <View className="border-border overflow-hidden rounded-xl border bg-background">
          {suggestions.map((item) => (
            <Pressable
              key={`${item.latitude}-${item.longitude}`}
              onPress={() => handleSelectSuggestion(item)}
              className="border-separator flex-row items-center justify-between gap-2 border-b px-3 py-2.5"
            >
              <Text className="flex-1 text-xs font-medium text-foreground" numberOfLines={2}>
                {item.displayName}
              </Text>
              <Text className="text-[11px] font-semibold text-accent">Pin</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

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
        <View className="gap-2">
          <MapPreview point={value} label={query.trim() || 'Selected Pin'} compact />
          <View className="flex-row items-center justify-between rounded-xl border border-border bg-background px-3 py-1.5">
            <Text className="text-[11px] font-medium text-muted">Adjust Pin</Text>
            <View className="flex-row gap-1.5">
              {([
                { label: 'N', dLat: 0.0008, dLng: 0 },
                { label: 'S', dLat: -0.0008, dLng: 0 },
                { label: 'W', dLat: 0, dLng: -0.0008 },
                { label: 'E', dLat: 0, dLng: 0.0008 },
              ] as const).map((dir) => (
                <Pressable
                  key={dir.label}
                  onPress={() => void handleNudgePin(dir.dLat, dir.dLng)}
                  className="rounded-lg border border-border bg-surface px-2.5 py-1"
                >
                  <Text className="text-[11px] font-bold text-foreground">{dir.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
