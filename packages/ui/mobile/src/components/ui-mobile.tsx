import { Text, View } from 'react-native';

export interface UiMobileProps {
  title?: string;
}

export function UiMobile({ title = 'Welcome to ui-mobile!' }: UiMobileProps) {
  return (
    <View className="p-4">
      <Text className="text-lg font-semibold text-foreground">{title}</Text>
    </View>
  );
}

export default UiMobile;
