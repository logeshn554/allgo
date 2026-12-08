import { Modal, ScrollView, Text, View } from 'react-native';
import type { CartDrawerProps } from '@org/app-core';
import { Button } from 'heroui-native/button';
import { AppEmptyState } from './app-empty-state';
import { CartLineItem } from './cart-line-item';
import { PriceSummary } from './price-summary';

/**
 * Slide-up mobile cart drawer modal.
 */
export function CartDrawer({
  isOpen,
  onClose,
  items,
  summary,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
  isCheckingOut = false,
}: CartDrawerProps) {
  return (
    <Modal visible={isOpen} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/50">
        <View className="max-h-[85%] rounded-t-3xl bg-background p-5">
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="text-lg font-semibold text-foreground">Your Cart</Text>
            <Button size="sm" variant="ghost" onPress={onClose}>
              Close
            </Button>
          </View>

          {items.length === 0 ? (
            <AppEmptyState
              title="Your cart is empty"
              description="Add items from a store to get started."
            />
          ) : (
            <ScrollView className="gap-3" showsVerticalScrollIndicator={false}>
              <View className="gap-2.5 pb-4">
                {items.map((item) => (
                  <CartLineItem
                    key={item.id}
                    item={item}
                    onUpdateQuantity={(qty) => onUpdateQuantity(item.id, qty)}
                    onRemove={() => onRemoveItem(item.id)}
                  />
                ))}
              </View>
              <PriceSummary summary={summary} />
              <View className="mt-4">
                <Button isDisabled={isCheckingOut} onPress={onCheckout}>
                  {isCheckingOut ? 'Checking out...' : 'Checkout'}
                </Button>
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}
