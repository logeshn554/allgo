import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { MERCHANT_BUSINESS_TYPES, type MerchantBusinessType } from '@org/constants';
import { Button } from 'heroui-native/button';
import { SelectField } from '../primitives/select-field';

export interface BusinessFormValues {
  ownerName: string;
  businessName: string;
  businessType: MerchantBusinessType;
}

export interface BusinessFormProps {
  initialValues?: Partial<BusinessFormValues>;
  onSubmit: (values: BusinessFormValues) => void;
  isSubmitting?: boolean;
}

export function BusinessForm({ initialValues, onSubmit, isSubmitting = false }: BusinessFormProps) {
  const [ownerName, setOwnerName] = useState(initialValues?.ownerName ?? '');
  const [businessName, setBusinessName] = useState(initialValues?.businessName ?? '');
  const [businessType, setBusinessType] = useState<MerchantBusinessType>(
    initialValues?.businessType ?? MERCHANT_BUSINESS_TYPES.RESTAURANT,
  );

  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Owner Name</Text>
        <TextInput
          value={ownerName}
          onChangeText={setOwnerName}
          placeholder="Owner full name"
          className="border-divider min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Business Name</Text>
        <TextInput
          value={businessName}
          onChangeText={setBusinessName}
          placeholder="Business name"
          className="border-divider min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <SelectField
        label="Business Type"
        value={businessType}
        onChange={setBusinessType}
        options={[
          { label: 'Restaurant', value: MERCHANT_BUSINESS_TYPES.RESTAURANT },
          { label: 'Home Kitchen', value: MERCHANT_BUSINESS_TYPES.HOME_KITCHEN },
          { label: 'Independent Store', value: MERCHANT_BUSINESS_TYPES.INDEPENDENT_STORE },
          { label: 'Multi-Branch', value: MERCHANT_BUSINESS_TYPES.MULTI_BRANCH },
          { label: 'Brand', value: MERCHANT_BUSINESS_TYPES.BRAND },
          { label: 'Individual Seller', value: MERCHANT_BUSINESS_TYPES.INDIVIDUAL_SELLER },
        ]}
      />
      <Button
        isDisabled={isSubmitting || !ownerName.trim() || !businessName.trim()}
        onPress={() => onSubmit({ ownerName, businessName, businessType })}
      >
        Save Business
      </Button>
    </View>
  );
}
