import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from 'heroui-native/button';
import { SelectField } from '../primitives/select-field';

export interface ItemFormValues {
  name: string;
  price: number;
  itemType: 'food' | 'grocery' | 'product' | 'home_food';
  description: string;
  stockQuantity: number;
}

export interface ItemFormProps {
  initialValues?: Partial<ItemFormValues>;
  onSubmit: (values: ItemFormValues) => void;
  isSubmitting?: boolean;
}

export function ItemForm({ initialValues, onSubmit, isSubmitting = false }: ItemFormProps) {
  const [name, setName] = useState(initialValues?.name ?? '');
  const [price, setPrice] = useState(String(initialValues?.price ?? ''));
  const [itemType, setItemType] = useState<ItemFormValues['itemType']>(
    initialValues?.itemType ?? 'food',
  );
  const [description, setDescription] = useState(initialValues?.description ?? '');
  const [stockQuantity, setStockQuantity] = useState(String(initialValues?.stockQuantity ?? '20'));

  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Item Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Masala Dosa"
          className="border-divider min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <View className="flex-row gap-2">
        <TextInput
          value={price}
          onChangeText={setPrice}
          keyboardType="numeric"
          placeholder="Price (INR)"
          className="border-divider min-h-11 flex-1 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
        <TextInput
          value={stockQuantity}
          onChangeText={setStockQuantity}
          keyboardType="numeric"
          placeholder="Stock"
          className="border-divider min-h-11 w-28 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <SelectField
        label="Item Type"
        value={itemType}
        onChange={setItemType}
        options={[
          { label: 'Food', value: 'food' },
          { label: 'Home Food', value: 'home_food' },
          { label: 'Grocery', value: 'grocery' },
          { label: 'Product', value: 'product' },
        ]}
      />
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="Description (optional)"
        className="border-divider min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
      />
      <Button
        isDisabled={isSubmitting || !name.trim() || !price.trim()}
        onPress={() =>
          onSubmit({
            name: name.trim(),
            price: Number.parseFloat(price) || 0,
            itemType,
            description: description.trim(),
            stockQuantity: Number.parseInt(stockQuantity, 10) || 0,
          })
        }
      >
        Save Item
      </Button>
    </View>
  );
}
