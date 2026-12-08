# Web, Mobile & Testing

## 1. Shared Web UI (`packages/ui/web`, `@org/ui-web`)

- **Design Contract**: Uses **HeroUI v3** (`@heroui/react` `^3.2.8`, `@heroui/styles` `^3.2.8`), Tailwind CSS v4, `oklch` semantic color tokens (`DESIGN.md`), `next-themes` (`class` + `data-theme`), and `@hugeicons/react`.
- **Root Setup**: `WebRootLayout` (`@org/ui-web/next`) sets `lang`, RTL/LTR `dir`, `data-brand`, CSP nonce meta, and wraps `ClientProviders` (`I18nProvider`, `ThemeProvider`, `Toast.Provider`).
- **Key Components**:
  - Shells: `AdminSidebarShell` (collapsible sidebar + mobile `Drawer`), `AppShell` (top bar + horizontal nav).
  - Auth: `AuthLayout`, `UnifiedIdentifierLoginForm`, `PhoneNumberForm`, `OTPVerificationForm`, `ProfileCompletionForm`, `AuthPhoneField` (defaults to `+91`), `QAdminAuthLayout`, `QAdminLoginForm`, `QAdminForgotPasswordForm`.
  - Data & Feedback: `AdminDataTable` (client-side search, sort, selection, pagination), `DeviceSessionsPanel`, `AppButton`, `AppInput`/`OtpInput`/`AppSelect`, `AppModal`/`AppDrawer`/`ConfirmationDialog`, `appToast`, `RouteErrorView`, `NotFoundView`, `ForbiddenView`.

## 2. Web Applications (`apps/web/*`)

All 4 web apps use Next.js 16 App Router, `proxy.ts` cookie/session checks, RSC `getServerIdentity()` guards, `@org/auth` clients, and `@org/api-client` (`createApiClient`).

| App            | Port   | Auth Flow                                                                                   | Wired Features                                                                                                                                                                          |
| -------------- | ------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web-admin`    | `3100` | Email+password, Phone+password, Phone OTP, Forgot/Reset Password (`platformStaff` required) | Analytics KPIs, Users CRUD/ban/impersonate/sessions/invites, Merchants & Partners verification (single & bulk), Orders & Rides tabs, Settings & Plans, Devices, Profile & Avatar upload |
| `web-customer` | `3101` | Phone OTP + Customer onboarding                                                             | Nearby store discovery, store catalog & quick order placement, follow/subscriptions, orders list, ride estimate & request, device sessions                                              |
| `web-merchant` | `3102` | Phone OTP + 2-step Owner/Business onboarding + Verification status                          | Store overview, add catalog item, store orders list & status transitions, merchant plan subscription, device sessions                                                                   |
| `web-driver`   | `3103` | Phone OTP + 3-step Profile/Capabilities/Vehicle onboarding + Verification status            | Online/offline duty toggle, available delivery jobs & acceptance, available ride requests & acceptance, earnings list, device sessions                                                  |

## 3. Mobile Applications (`apps/mobile/*` & `packages/ui/mobile`)

- **Shared Mobile UI (`@org/ui-mobile`)**: Built with **HeroUI Native** (`^1.1.1`), **Uniwind** (`^1.14.0`), Tailwind CSS v4, and `oklch` light/dark theme tokens (`MobileProviders`, `MobileRootLayout`, `MobileThemeSwitch`, `MobileHomePage`, `useMobileStackScreenOptions`, `useMobileTabScreenOptions`).
- **Apps**:
  - `mobile-customer` (`allgo-customer`): `(tabs)` (`home`, `explore`, `cart`, `account`), `(auth)` (`login`, `register`), `products/[productId]`, `checkout`.
  - `mobile-merchant` (`allgo-merchant`): `(tabs)` (`dashboard`, `orders`, `products`, `store`, `account`), `(auth)` (`login`, `register`), `analytics`, `inventory`.
  - `mobile-driver` (`allgo-driver`): `(tabs)` (`home`, `deliveries`, `map`, `earnings`, `profile`), `(auth)` (`login`, `register`), `delivery/[deliveryId]`.
- **Status**: Navigation skeletons and Expo/Uniwind/EAS build configs (`tools/scripts/eas-build-*.mjs`) are in place; all screens currently render `MobileHomePage` placeholders without API or auth wiring.

## 4. Testing, Linting & CI

- **Unit Tests (`tests/platform.spec.ts`)**: Vitest (`vitest.config.ts`) covering RBAC/ABAC (`@org/permissions`), order/ride state machines, ride fare & commission math, partner eligibility/ranking, env/CORS validation, HMAC webhook verification, Zod schemas, and NestJS `GlobalExceptionFilter` & guards.
- **E2E (`tools/e2e/web-*-e2e`)**: 4 Playwright projects configured via `nxE2EPreset` (Chromium, Firefox, WebKit) with starter `Welcome` smoke tests.
- **Linting (`.oxlintrc.json`)**: `oxlint` with `eslint`, `typescript`, `unicorn`, `oxc`, `import`, `promise`, plus framework overrides (`react`, `nextjs`, `jsx-a11y`, `node`).
- **CI (`.github/workflows/ci.yml`)**: Runs on `push` to `main` and `pull_request` using Node 24 and Nx Cloud distributed execution (`nx format:check` + `nx run-many -t lint test build typecheck e2e`).
