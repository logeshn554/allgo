import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import {
  AddressSummary,
  AppBadge,
  AppEmptyState,
  Avatar,
  BottomSheet,
  CartLineItem,
  CatalogItemCard,
  CategoryChips,
  ConfirmDialog,
  DeliveryActionBar,
  DeliveryJobCard,
  DeliveryTrackingCard,
  DeviceSessionsList,
  Divider,
  DriverInfoCard,
  DutyToggle,
  EarningsList,
  KpiGrid,
  ListRow,
  MapPreview,
  MenuSection,
  MerchantItemRow,
  MobileThemeSwitch,
  MoneyText,
  NotificationList,
  OfferBadge,
  OrderActionBar,
  OrderCard,
  OrderItemsList,
  OrderStatusTimeline,
  OtpInput,
  PayoutCard,
  PhoneField,
  PriceSummary,
  ProfileHeader,
  QuantityStepper,
  RatingStars,
  RideEstimateCard,
  RideHistoryItem,
  SearchBar,
  SegmentedControl,
  SimpleBarChart,
  SkeletonCard,
  SosButton,
  StatusBadge,
  Stepper,
  StoreCard,
  SwitchRow,
  VerificationStatusBanner,
} from '@org/ui-mobile';

/**
 * Dev-only component gallery for light/dark and loading/empty/error verification.
 */
export default function ComponentsGalleryScreen() {

  const [search, setSearch] = useState('');
  const [seg, setSeg] = useState<'a' | 'b'>('a');
  const [qty, setQty] = useState(1);
  const [rating, setRating] = useState(4);
  const [sw, setSw] = useState(true);
  const [otp, setOtp] = useState('123456');
  const [phone, setPhone] = useState('9876543210');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  if (!__DEV__) {
    return null;
  }

  return (
    <ScrollView className="flex-1 bg-background p-4">
      <View className="gap-4 pb-12">
        <View className="flex-row items-center justify-between">
          <Text className="text-xl font-bold text-foreground">UI Mobile Gallery</Text>
          <MobileThemeSwitch />
        </View>

        <AppBadge label="Success Badge" tone="success" />
        <StatusBadge kind="order" status="preparing" />
        <Avatar name="AllGo User" />
        <Divider />
        <SkeletonCard />
        <SearchBar value={search} onChangeText={setSearch} />
        <SegmentedControl
          value={seg}
          onChange={setSeg}
          options={[
            { label: 'Tab A', value: 'a' },
            { label: 'Tab B', value: 'b' },
          ]}
        />
        <QuantityStepper value={qty} onChange={setQty} />
        <RatingStars value={rating} onChange={setRating} />
        <SwitchRow label="Online" value={sw} onValueChange={setSw} />
        <ListRow title="List Row" subtitle="Subtitle" />
        <MenuSection title="Menu" items={[{ title: 'Item 1', onPress: () => setSheetOpen(true) }]} />
        <OtpInput value={otp} onChangeText={setOtp} />
        <PhoneField value={phone} onChangeText={setPhone} />
        <MoneyText amount={250} />

        <OfferBadge title="Welcome" discountLabel="20% OFF" code="ALLGO20" />
        <StoreCard
          store={{
            storeId: 's1',
            storeName: 'Sample Store',
            slug: 'sample-store',
            merchantAccountId: 'm1',
            businessType: 'restaurant',
            brandId: null,
            brandName: 'AllGo Kitchen',
            latitude: 0,
            longitude: 0,
            distanceKm: 1.2,
            serviceRadiusKm: 5,
            isOpen: true,
            isSubscribed: false,
            ratingAverage: 4.8,
            ratingCount: 20,
          }}
          onSelect={() => undefined}
        />
        <CatalogItemCard
          item={{
            id: 'i1',
            storeId: 's1',
            name: 'Masala Dosa',
            itemType: 'food',
            basePrice: 90,
            isAvailable: true,
          }}
          onAdd={() => undefined}
        />
        <CartLineItem
          item={{ id: 'c1', catalogItemId: 'i1', name: 'Masala Dosa', unitPrice: 90, quantity: 2 }}
          onUpdateQuantity={() => undefined}
          onRemove={() => undefined}
        />
        <PriceSummary
          summary={{
            subtotal: 180,
            deliveryFee: 20,
            taxAmount: 9,
            discountAmount: 0,
            totalAmount: 209,
          }}
        />
        <OrderCard
          order={{
            id: 'o1',
            orderNumber: 'ORD-101',
            orderType: 'food',
            status: 'preparing',
            paymentStatus: 'captured',
            customerId: 'c1',
            merchantAccountId: 'm1',
            storeId: 's1',
            subtotal: '180',
            deliveryFee: '20',
            taxAmount: '9',
            discountAmount: '0',
            totalAmount: '209',
            currency: 'INR',
            createdAt: new Date().toISOString(),
          }}
        />
        <OrderStatusTimeline status="cancelled" />
        <OrderItemsList items={[{ id: '1', name: 'Dosa', quantity: 2, unitPrice: 90 }]} />
        <OrderActionBar status="confirmed" onTransition={() => undefined} />

        <DutyToggle isOnline={sw} onToggle={setSw} />
        <DeliveryJobCard
          job={{
            id: 'j1',
            orderId: 'o1',
            partnerId: null,
            status: 'offered',
            pickupLatitude: 0,
            pickupLongitude: 0,
            dropoffLatitude: 0,
            dropoffLongitude: 0,
            estimatedDistanceKm: 2.5,
            payoutAmount: '45',
          }}
          actions={[{ label: 'Accept', onPress: () => undefined }]}
        />
        <DeliveryActionBar primaryLabel="Pick Up" onPrimary={() => undefined} />
        <DeliveryTrackingCard status="picked_up" driverName="Ravi" etaMinutes={12} />
        <EarningsList items={[]} totalEarnings={0} />
        <PayoutCard availableBalance={1200} onRequestPayout={() => setDialogOpen(true)} />
        <SimpleBarChart data={[{ label: 'Mon', value: 40 }, { label: 'Tue', value: 80 }]} />
        <KpiGrid items={[{ id: '1', label: 'Orders', value: '12' }]} />

        <RideEstimateCard
          estimate={{
            categoryId: 'r1',
            categoryName: 'Bike Taxi',
            vehicleType: 'motorcycle',
            distanceKm: 3.2,
            estimatedDurationMin: 10,
            baseFare: 15,
            distanceFare: 18,
            timeFare: 10,
            minimumFare: 25,
            platformCommission: 8,
            totalFare: 43,
            partnerEarnings: 35,
            currency: 'INR',
          }}
          onSelect={() => undefined}
        />
        <DriverInfoCard name="Ravi" vehicleLabel="Honda Activa" rating={4.9} />
        <SosButton onPress={() => undefined} />
        <RideHistoryItem
          trip={{
            id: 't1',
            rideRequestId: 'rr1',
            customerId: 'c1',
            partnerId: 'p1',
            categoryId: 'r1',
            status: 'completed',
            pickupAddress: 'MG Road',
            dropoffAddress: 'Indiranagar',
            estimatedFare: '50',
            finalFare: '52',
            currency: 'INR',
            createdAt: new Date().toISOString(),
          }}
        />

        <MerchantItemRow
          id="m1"
          name="Filter Coffee"
          price={40}
          stock={15}
          isAvailable
          onToggleAvailability={() => undefined}
        />
        <CategoryChips
          categories={[{ id: 'all', label: 'All' }]}
          selectedId="all"
          onSelect={() => undefined}
        />
        <MapPreview point={null} />
        <AddressSummary label="Home" addressLine1="12th Main" city="Bengaluru" />
        <Stepper
          steps={[
            { id: '1', label: 'Step 1' },
            { id: '2', label: 'Step 2' },
          ]}
          currentStep={0}
        />
        <VerificationStatusBanner status="pending" />
        <ProfileHeader name="Asha" phone="9876543210" verificationStatus="approved" />
        <DeviceSessionsList sessions={[]} onRevoke={() => undefined} />
        <NotificationList items={[]} />
        <AppEmptyState title="Empty State" description="Gallery empty state" />

        <BottomSheet visible={sheetOpen} title="Sheet" onClose={() => setSheetOpen(false)}>
          <Text className="text-sm text-foreground">Bottom sheet content</Text>
        </BottomSheet>
        <ConfirmDialog
          visible={dialogOpen}
          title="Confirm?"
          onCancel={() => setDialogOpen(false)}
          onConfirm={() => setDialogOpen(false)}
        />
      </View>
    </ScrollView>
  );
}
