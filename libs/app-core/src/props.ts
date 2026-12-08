import type {
  DeliveryJobStatus,
  OrderStatus,
  PartnerCapability,
  VerificationStatus,
} from '@org/constants';
import type {
  DeliveryJobSummary,
  FareEstimateResult,
  GeoPoint,
  NearbyStoreResult,
  OrderSummary,
  RideTripSummary,
} from '@org/types';

export interface CatalogItemSummary {
  id: string;
  storeId: string;
  name: string;
  description?: string | null;
  itemType: string;
  basePrice: number;
  isAvailable: boolean;
  imageUrl?: string | null;
}

export interface CartLineItemData {
  id: string;
  catalogItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  notes?: string | null;
}

export interface PriceSummaryData {
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
}

export interface CustomerAddressSummary {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export interface RideCategorySummary {
  id: string;
  code: string;
  name: string;
  vehicleType: string;
}

export interface PartnerEarningSummary {
  id: string;
  sourceType: string;
  sourceId: string;
  grossAmount: string;
  platformCommission: string;
  netAmount: string;
  createdAt: string;
}

export interface OrderTimelineStep {
  status: OrderStatus;
  label: string;
  completed: boolean;
  current: boolean;
}

export interface StoreCardProps {
  store: NearbyStoreResult;
  onSelect: (storeId: string) => void;
  onFollow?: (storeId: string) => void;
  isFollowing?: boolean;
}

export interface CatalogItemCardProps {
  item: CatalogItemSummary;
  quantityInCart?: number;
  onAdd: (itemId: string) => void;
  onUpdateQuantity?: (itemId: string, qty: number) => void;
}

export interface CartLineItemProps {
  item: CartLineItemData;
  onUpdateQuantity: (qty: number) => void;
  onRemove: () => void;
}

export interface PriceSummaryProps {
  summary: PriceSummaryData;
  currency?: string;
}

export interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartLineItemData[];
  summary: PriceSummaryData;
  onUpdateQuantity: (itemId: string, qty: number) => void;
  onRemoveItem: (itemId: string) => void;
  onCheckout: () => void;
  isCheckingOut?: boolean;
}

export interface OrderCardProps {
  order: OrderSummary;
  onSelect?: (orderId: string) => void;
  actionLabel?: string;
  onAction?: (orderId: string) => void;
}

export interface OrderStatusTimelineProps {
  status: OrderStatus;
  steps?: OrderTimelineStep[];
}

export interface AddressPickerProps {
  addresses: CustomerAddressSummary[];
  selectedId?: string;
  onSelect: (addressId: string) => void;
  onAddNew?: () => void;
}

export interface OfferBadgeProps {
  title: string;
  discountLabel: string;
  code?: string;
}

export interface RideRequestFormProps {
  categories: RideCategorySummary[];
  pickup: GeoPoint | null;
  dropoff: GeoPoint | null;
  onPickupChange: (point: GeoPoint, address: string) => void;
  onDropoffChange: (point: GeoPoint, address: string) => void;
  onEstimate: () => void;
  isEstimating?: boolean;
}

export interface RideEstimateCardProps {
  estimate: FareEstimateResult;
  selected?: boolean;
  onSelect: (categoryId: string) => void;
}

export interface TripStatusCardProps {
  trip: RideTripSummary;
  onCancel?: () => void;
  onSafetyReport?: () => void;
}

export interface LocationPickerProps {
  value: GeoPoint | null;
  address?: string;
  onChange: (point: GeoPoint, address?: string) => void;
  onUseCurrentLocation: () => void;
  isLocating?: boolean;
}

export interface DeliveryJobAction {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
}

export interface DeliveryJobCardProps {
  job: DeliveryJobSummary;
  actions?: DeliveryJobAction[];
  onAccept?: (jobId: string) => void;
  onAdvanceStatus?: (jobId: string, nextStatus: DeliveryJobStatus) => void;
}

export interface DutyToggleProps {
  isOnline: boolean;
  activeCapability?: PartnerCapability | null;
  onToggle: (isOnline: boolean) => void;
  isLoading?: boolean;
}

export interface EarningsListProps {
  items: PartnerEarningSummary[];
  totalEarnings: number;
  currency?: string;
}

export interface StepperStep {
  id: string;
  label: string;
  description?: string;
}

export interface StepperProps {
  steps: StepperStep[];
  currentStep: number;
}

export interface MobileFileAsset {
  uri: string;
  name: string;
  type: string;
}

export interface FileUploadProps {
  label: string;
  accept?: string;
  maxSizeMb?: number;
  value?: string | null;
  onUpload: (file: MobileFileAsset | unknown) => Promise<void>;
  isUploading?: boolean;
}

export interface VerificationStatusBannerProps {
  status: VerificationStatus;
  reason?: string | null;
  onAction?: () => void;
  actionLabel?: string;
}

export interface DataTableColumn<T> {
  key: keyof T | string;
  header: string;
  sortable?: boolean;
}

export interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  keyField: keyof T;
  searchPlaceholder?: string;
  pageSize?: number;
  totalCount?: number;
  page?: number;
  onPageChange?: (page: number) => void;
  isLoading?: boolean;
}
