import { useState, type ComponentProps } from 'react';
import { ScrollView } from 'react-native';
import { EarningsList, PayoutCard, useToast } from '@org/ui-mobile';

const SAMPLE_EARNINGS: ComponentProps<typeof EarningsList>['items'] = [
  {
    id: 'earn-1',
    sourceType: 'delivery',
    sourceId: 'deliv-1001',
    grossAmount: '180.00',
    platformCommission: '20.00',
    netAmount: '160.00',
    createdAt: 'Today, 10:30 AM',
  },
  {
    id: 'earn-2',
    sourceType: 'delivery',
    sourceId: 'deliv-1002',
    grossAmount: '230.00',
    platformCommission: '20.00',
    netAmount: '210.00',
    createdAt: 'Today, 12:15 PM',
  },
];

export default function DriverEarningsScreen() {
  const [isRequesting, setIsRequesting] = useState(false);
  const { showToast } = useToast();

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <PayoutCard
        availableBalance={370}
        isRequesting={isRequesting}
        onRequestPayout={() => {
          setIsRequesting(true);
          showToast({
            title: 'Payout requested',
            description: 'Your payout is being processed.',
            tone: 'success',
          });
          setIsRequesting(false);
        }}
      />

      <EarningsList items={SAMPLE_EARNINGS} totalEarnings={370} />
    </ScrollView>
  );
}
