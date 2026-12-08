import { useState } from 'react';
import { ScrollView } from 'react-native';
import { MerchantItemRow, StockAdjuster, useToast } from '@org/ui-mobile';

export default function MerchantInventoryScreen() {
  const { showToast } = useToast();
  const [stock, setStock] = useState(24);
  const [isAvailable, setIsAvailable] = useState(true);

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <MerchantItemRow
        id="item-1"
        name="Masala Dosa"
        price={180}
        stock={stock}
        isAvailable={isAvailable}
        onToggleAvailability={(_id, next) => setIsAvailable(next)}
      />

      <StockAdjuster
        itemName="Masala Dosa"
        currentStock={stock}
        onAdjust={(delta, reason) => {
          setStock((prev) => Math.max(0, prev + delta));
          showToast({
            title: 'Stock Adjusted',
            description: `${delta > 0 ? `+${delta}` : delta} (${reason})`,
            tone: 'success',
          });
        }}
      />
    </ScrollView>
  );
}
