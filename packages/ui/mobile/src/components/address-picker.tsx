import { Pressable, Text, View } from 'react-native';
import type { AddressPickerProps } from '@org/app-core';
import { Button } from 'heroui-native/button';
import { AppEmptyState } from './app-empty-state';

/**
 * Saved customer address selector for mobile checkout and delivery flows.
 */
export function AddressPicker({ addresses, selectedId, onSelect, onAddNew }: AddressPickerProps) {
  return (
    <View className="gap-3">
      {addresses.length === 0 ? (
        <AppEmptyState
          title="No saved addresses"
          description="Add a delivery address to continue."
          action={
            onAddNew ? (
              <Button size="sm" onPress={onAddNew}>
                Add Address
              </Button>
            ) : undefined
          }
        />
      ) : (
        <View className="gap-2.5">
          {addresses.map((address) => {
            const isSelected = address.id === selectedId;
            return (
              <Pressable
                key={address.id}
                onPress={() => onSelect(address.id)}
                className={`rounded-xl border p-3.5 ${
                  isSelected ? 'border-accent bg-accent/10' : 'border-divider bg-surface'
                }`}
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm font-semibold text-foreground">{address.label}</Text>
                  {address.isDefault ? (
                    <Text className="text-xs font-medium text-accent">Default</Text>
                  ) : null}
                </View>
                <Text className="mt-1 text-xs text-muted">
                  {address.addressLine1}, {address.city}
                </Text>
              </Pressable>
            );
          })}
          {onAddNew ? (
            <Button variant="tertiary" onPress={onAddNew}>
              Add New Address
            </Button>
          ) : null}
        </View>
      )}
    </View>
  );
}
