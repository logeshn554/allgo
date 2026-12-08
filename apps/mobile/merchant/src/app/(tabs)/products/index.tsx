import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from 'heroui-native/button';
import { ItemForm, MerchantItemRow, useToast, type ItemFormValues } from '@org/ui-mobile';

interface CatalogItem {
  id: string;
  name: string;
  price: number;
  stock: number;
  isAvailable: boolean;
}

const INITIAL_ITEMS: CatalogItem[] = [
  { id: 'item-1', name: 'Masala Dosa', price: 180, stock: 24, isAvailable: true },
  { id: 'item-2', name: 'Filter Coffee', price: 90, stock: 40, isAvailable: true },
];

export default function MerchantProductsScreen() {
  const { showToast } = useToast();
  const [items, setItems] = useState<CatalogItem[]>(INITIAL_ITEMS);
  const [showForm, setShowForm] = useState(false);

  const handleToggle = (id: string, next: boolean) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, isAvailable: next } : item)));
  };

  const handleCreateItem = (values: ItemFormValues) => {
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}`,
        name: values.name,
        price: values.price,
        stock: values.stockQuantity,
        isAvailable: true,
      },
    ]);
    setShowForm(false);
    showToast({ title: 'Item Added', description: `${values.name} added to catalog`, tone: 'success' });
  };

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <View className="flex-row gap-2">
        <Button className="flex-1" onPress={() => setShowForm((v) => !v)}>
          {showForm ? 'Cancel' : 'Add Product'}
        </Button>
        <Button variant="secondary" onPress={() => router.push('/inventory')}>
          Inventory
        </Button>
      </View>

      {showForm ? <ItemForm onSubmit={handleCreateItem} /> : null}

      <View className="gap-2">
        {items.map((item) => (
          <MerchantItemRow
            key={item.id}
            id={item.id}
            name={item.name}
            price={item.price}
            stock={item.stock}
            isAvailable={item.isAvailable}
            onToggleAvailability={handleToggle}
          />
        ))}
      </View>
    </ScrollView>
  );
}
