# Shared Components & Platform-Neutral Logic Contract

All reusable UI components live in **`@org/ui-web`** (`packages/ui/web`) and **`@org/ui-mobile`** (`packages/ui/mobile`).
All platform-neutral prop types, view-model helpers, hooks, and geolocation interfaces live in **`@org/app-core`** (`libs/app-core`).

> **Rule:** UI kits import prop types and logic from `@org/app-core` — never duplicate business logic between web and mobile.

---

## 1. Existing Shared Components

| Component                                                                                                                                 | `@org/ui-web`            | `@org/ui-mobile`           | Notes                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | -------------------------- | ---------------------------------------------- |
| `WebRootLayout` / `MobileRootLayout`                                                                                                      | Yes (`@org/ui-web/next`) | Yes                        | Root providers + theme                         |
| `ClientProviders` / `MobileProviders`                                                                                                     | Yes                      | Yes                        | HeroUI + theme providers                       |
| `ThemeSwitch` / `MobileThemeSwitch`                                                                                                       | Yes                      | Yes                        | Light/dark toggle                              |
| `AdminSidebarShell`                                                                                                                       | Yes                      | No (web admin only)        | Collapsible sidebar + mobile drawer            |
| `AppShell`                                                                                                                                | Yes                      | No (mobile uses Expo Tabs) | Sticky top bar + nav                           |
| `AuthLayout`, `AuthCard`, `AuthHeader`, `AuthFooter`                                                                                      | Yes                      | Planned                    | Auth shell & alerts                            |
| `PhoneNumberForm`, `OTPVerificationForm`, `ProfileCompletionForm`, `UnifiedIdentifierLoginForm`, `EmailPasswordForm`, `QAdminLoginForm`   | Yes                      | Planned                    | Auth forms                                     |
| `AppButton`                                                                                                                               | Yes                      | Planned                    | Must use `isLoading` (fix `isPending` callers) |
| `AppInput`, `PasswordInput`, `PhoneInput`, `OtpInput`, `AppSelect`, `AppCheckbox`, `AppRadioGroup`, `AppSwitch`, `FormField`, `FormError` | Yes                      | Planned                    | Form primitives                                |
| `AppCard`, `AdminStatCard`, `AdminWorkspaceTile`, `AdminPageSkeleton`                                                                     | Yes                      | Planned                    | Cards & skeletons                              |
| `AdminDataTable`, `AppTable`, `AppPagination`, `AppTabs`, `AppAvatar`, `AppBadge`                                                         | Yes                      | Planned                    | Data display                                   |
| `AppModal`, `AppDrawer`, `ConfirmationDialog`, `AppDropdown`                                                                              | Yes                      | Planned                    | Overlays                                       |
| `AppSpinner`, `AppSkeleton`, `AppEmptyState`, `AppErrorState`, `appToast`                                                                 | Yes                      | Planned                    | Feedback                                       |
| `DeviceSessionsPanel`                                                                                                                     | Yes                      | Planned                    | Active sessions table                          |
| `RouteErrorView`, `NotFoundView`, `ForbiddenView`                                                                                         | Yes                      | Planned                    | Error boundaries                               |

---

## 2. Planned Components (Prop Types in `@org/app-core`)

### Commerce

- **`StoreCard`** (`StoreCardProps`): `{ store: NearbyStoreResult; onSelect: (storeId: string) => void; onFollow?: (storeId: string) => void; isFollowing?: boolean }`
- **`CatalogItemCard`** (`CatalogItemCardProps`): `{ item: CatalogItemSummary; quantityInCart?: number; onAdd: (itemId: string) => void; onUpdateQuantity?: (itemId: string, qty: number) => void }`
- **`CartDrawer`** (`CartDrawerProps`): `{ isOpen: boolean; onClose: () => void; items: CartLineItemData[]; summary: PriceSummaryData; onUpdateQuantity: (itemId: string, qty: number) => void; onRemoveItem: (itemId: string) => void; onCheckout: () => void; isCheckingOut?: boolean }`
- **`CartLineItem`** (`CartLineItemProps`): `{ item: CartLineItemData; onUpdateQuantity: (qty: number) => void; onRemove: () => void }`
- **`PriceSummary`** (`PriceSummaryProps`): `{ summary: PriceSummaryData; currency?: string }`
- **`OrderCard`** (`OrderCardProps`): `{ order: OrderSummary; onSelect?: (orderId: string) => void; actionLabel?: string; onAction?: (orderId: string) => void }`
- **`OrderStatusTimeline`** (`OrderStatusTimelineProps`): `{ status: OrderStatus; steps?: OrderTimelineStep[] }`
- **`AddressPicker`** (`AddressPickerProps`): `{ addresses: CustomerAddressSummary[]; selectedId?: string; onSelect: (addressId: string) => void; onAddNew?: () => void }`
- **`OfferBadge`** (`OfferBadgeProps`): `{ title: string; discountLabel: string; code?: string }`

### Mobility & Delivery

- **`RideRequestForm`** (`RideRequestFormProps`): `{ categories: RideCategorySummary[]; pickup: GeoPoint | null; dropoff: GeoPoint | null; onPickupChange: (p: GeoPoint, address: string) => void; onDropoffChange: (p: GeoPoint, address: string) => void; onEstimate: () => void; isEstimating?: boolean }`
- **`RideEstimateCard`** (`RideEstimateCardProps`): `{ estimate: FareEstimateResult; selected?: boolean; onSelect: (categoryId: string) => void }`
- **`TripStatusCard`** (`TripStatusCardProps`): `{ trip: RideTripSummary; onCancel?: () => void; onSafetyReport?: () => void }`
- **`LocationPicker`** (`LocationPickerProps`): `{ value: GeoPoint | null; address?: string; onChange: (point: GeoPoint, address?: string) => void; onUseCurrentLocation: () => void; isLocating?: boolean }`
- **`DeliveryJobCard`** (`DeliveryJobCardProps`): `{ job: DeliveryJobSummary; onAccept?: (jobId: string) => void; onAdvanceStatus?: (jobId: string, nextStatus: DeliveryJobStatus) => void }`
- **`DutyToggle`** (`DutyToggleProps`): `{ isOnline: boolean; activeCapability?: PartnerCapability | null; onToggle: (isOnline: boolean) => void; isLoading?: boolean }`
- **`EarningsList`** (`EarningsListProps`): `{ items: PartnerEarningSummary[]; totalEarnings: number; currency?: string }`

### Onboarding, Forms & Data

- **`Stepper`** (`StepperProps`): `{ steps: { id: string; label: string; description?: string }[]; currentStep: number }`
- **`FileUpload`** (`FileUploadProps`): `{ label: string; accept?: string; maxSizeMb?: number; value?: string | null; onUpload: (file: File | { uri: string; name: string; type: string }) => Promise<void>; isUploading?: boolean }`
- **`VerificationStatusBanner`** (`VerificationStatusBannerProps`): `{ status: VerificationStatus; reason?: string | null; onAction?: () => void; actionLabel?: string }`
- **`DataTable<T>`** (`DataTableProps<T>`): Generalized from `AdminDataTable` — `{ data: T[]; columns: DataTableColumn<T>[]; keyField: keyof T; searchPlaceholder?: string; pageSize?: number; totalCount?: number; page?: number; onPageChange?: (page: number) => void; isLoading?: boolean }`
- **`AppEmptyState` Usage Rules**: Every list, table, cart, and feed must render `<AppEmptyState title="..." description="..." action={...} />` when `items.length === 0 && !isLoading` instead of blank space or ad-hoc `<p>No items</p>` text.
