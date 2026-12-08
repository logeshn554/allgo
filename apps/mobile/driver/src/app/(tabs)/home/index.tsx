import { useState, type ComponentProps } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import {
  DutyToggle,
  JobOfferCard,
  VerificationStatusBanner,
  useToast,
} from '@org/ui-mobile';

type JobOffer = ComponentProps<typeof JobOfferCard>['job'];

const SAMPLE_OFFER: JobOffer = {
  id: 'job-offer-101',
  orderId: 'order-501',
  partnerId: 'partner-1',
  status: 'offered',
  payoutAmount: '145.00',
  estimatedDistanceKm: 3.4,
  pickupLatitude: 12.9716,
  pickupLongitude: 77.5946,
  dropoffLatitude: 12.9352,
  dropoffLongitude: 77.6245,
};

export default function DriverHomeScreen() {
  const [isOnline, setIsOnline] = useState(true);
  const [offer, setOffer] = useState<JobOffer | null>(SAMPLE_OFFER);
  const { showToast } = useToast();

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <VerificationStatusBanner status="approved" />

      <DutyToggle
        isOnline={isOnline}
        activeCapability="delivery"
        onToggle={(next) => {
          setIsOnline(next);
          showToast({
            title: next ? 'You are online' : 'You are offline',
            tone: next ? 'success' : 'info',
          });
        }}
      />

      {isOnline && offer ? (
        <JobOfferCard
          job={offer}
          secondsRemaining={28}
          onAccept={(jobId) => {
            setOffer(null);
            showToast({ title: 'Offer accepted', tone: 'success' });
            router.push(`/delivery/${jobId}`);
          }}
          onDecline={() => {
            setOffer(null);
            showToast({ title: 'Offer declined', tone: 'info' });
          }}
        />
      ) : null}
    </ScrollView>
  );
}
