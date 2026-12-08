# Missing API Contracts

All new endpoints follow the NestJS `/api` prefix, `ResponseEnvelopeInterceptor` (`{ success: true, data }`), `GlobalExceptionFilter`, `AuthGuard`, and `ZodValidationPipe` (`@org/validation`).

---

## 1. Commerce (`apps/api/src/{catalog,orders,discovery,subscriptions}`)

| Method & Route                                | Zod Schema (`@org/validation`) | Response Type (`@org/types`) | Permission / Guard                |
| --------------------------------------------- | ------------------------------ | ---------------------------- | --------------------------------- |
| `PATCH /api/cart/items/:itemId`               | `updateCartItemSchema`         | `CartItemSummary`            | `AuthGuard` + customer ownership  |
| `DELETE /api/cart/items/:itemId`              | —                              | `{ removed: boolean }`       | `AuthGuard` + customer ownership  |
| `POST /api/orders/:orderId/refund`            | `createRefundSchema`           | `RefundSummary`              | `orders:refund`                   |
| `POST /api/payments/webhook/:provider`        | `paymentWebhookSchema`         | `{ received: boolean }`      | `verifyWebhookSignature` (public) |
| `GET /api/catalog/stores/:storeId/categories` | —                              | `CatalogCategorySummary[]`   | Public                            |
| `POST /api/catalog/categories`                | `createCatalogCategorySchema`  | `CatalogCategorySummary`     | `catalog:manage`                  |
| `PATCH /api/catalog/items/:itemId`            | `updateCatalogItemSchema`      | `CatalogItemSummary`         | `catalog:manage`                  |
| `DELETE /api/catalog/items/:itemId`           | —                              | `{ deleted: boolean }`       | `catalog:manage`                  |
| `POST /api/catalog/items/:itemId/variants`    | `createProductVariantSchema`   | `ProductVariantSummary`      | `catalog:manage`                  |
| `POST /api/catalog/items/:itemId/images`      | `addProductImageSchema`        | `ProductImageSummary`        | `catalog:manage`                  |
| `GET /api/catalog/stores/:storeId/menus`      | —                              | `MenuSummary[]`              | Public                            |
| `POST /api/catalog/menus`                     | `createMenuSchema`             | `MenuSummary`                | `catalog:manage`                  |
| `GET /api/catalog/stores/:storeId/offers`     | —                              | `OfferSummary[]`             | Public                            |
| `POST /api/catalog/offers`                    | `createOfferSchema`            | `OfferSummary`               | `catalog:manage`                  |
| `POST /api/orders/:orderId/review`            | `createReviewSchema`           | `CustomerReviewSummary`      | `AuthGuard` + customer ownership  |

---

## 2. Mobility & Delivery (`apps/api/src/{partners,rides}`)

| Method & Route                       | Zod Schema (`@org/validation`) | Response Type (`@org/types`) | Permission / Guard              |
| ------------------------------------ | ------------------------------ | ---------------------------- | ------------------------------- |
| `POST /api/partners/documents`       | `uploadPartnerDocumentSchema`  | `PartnerDocumentSummary`     | `AuthGuard` + partner ownership |
| `GET /api/partners/payouts`          | `paginationQuerySchema`        | `PartnerPayoutSummary[]`     | `AuthGuard` + partner ownership |
| `POST /api/partners/payouts/request` | `requestPayoutSchema`          | `PartnerPayoutSummary`       | `AuthGuard` + approved partner  |
| `GET /api/partners/ratings`          | —                              | `PartnerRatingSummary[]`     | `AuthGuard` + partner ownership |
| `POST /api/rides/quotes`             | `rideEstimateSchema`           | `RideQuoteSummary[]`         | `AuthGuard`                     |
| `GET /api/rides/trips/:tripId`       | —                              | `RideTripSummary`            | `AuthGuard` + trip participant  |

---

## 3. Platform, Merchants, Users & Admin (`apps/api/src/{admin,merchants,users,notifications}`)

| Method & Route                                     | Zod Schema (`@org/validation`) | Response Type (`@org/types`) | Permission / Guard        |
| -------------------------------------------------- | ------------------------------ | ---------------------------- | ------------------------- |
| `POST /api/admin/invitations/accept`               | `acceptInvitationSchema`       | `{ accepted: boolean }`      | `AuthGuard`               |
| `POST /api/merchants/invitations/accept`           | `acceptInvitationSchema`       | `{ accepted: boolean }`      | `AuthGuard`               |
| `POST /api/merchants/:merchantId/documents`        | `uploadMerchantDocumentSchema` | `MerchantDocumentSummary`    | `merchant:update`         |
| `PUT /api/merchants/stores/:storeId/hours`         | `upsertBusinessHoursSchema`    | `BusinessHourSummary[]`      | `store:manage`            |
| `PUT /api/merchants/stores/:storeId/service-areas` | `upsertServiceAreasSchema`     | `ServiceAreaSummary[]`       | `store:manage`            |
| `POST /api/merchants/:merchantId/content`          | `createMerchantContentSchema`  | `MerchantContentSummary`     | `catalog:manage`          |
| `GET /api/admin/audit-logs`                        | `paginationQuerySchema`        | `AuditLogSummary[]`          | `admin:dashboard:read`    |
| `GET /api/admin/payouts`                           | `paginationQuerySchema`        | `PartnerPayoutSummary[]`     | `partners:payouts:manage` |
| `PATCH /api/admin/payouts/:payoutId`               | `processPayoutSchema`          | `PartnerPayoutSummary`       | `partners:payouts:manage` |
