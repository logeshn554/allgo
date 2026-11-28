import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT_DIR = path.resolve(import.meta.dirname, '../../');
const CUSTOMER_WEB_DIR = path.join(ROOT_DIR, 'apps/customer-web');

function walkTsxFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTsxFiles(full, acc);
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) acc.push(full);
  }
  return acc;
}

describe('Customer Web Portal (@allgo/customer-web)', () => {
  it('exposes (auth), (public), and (private) route groups, proxy.ts middleware, and nextjs-toploader', () => {
    const requiredFiles = [
      'proxy.ts',
      'components/CustomerShell.tsx',
      'components/CustomerSessionContext.tsx',
      'components/TopLoader.tsx',
      'lib/server-auth.ts',
      'app/(auth)/layout.tsx',
      'app/(auth)/login/page.tsx',
      'app/(auth)/signup/page.tsx',
      'app/(public)/layout.tsx',
      'app/(public)/loading.tsx',
      'app/(public)/page.tsx',
      'app/(public)/search/page.tsx',
      'app/(public)/store/[outletId]/page.tsx',
      'app/(public)/rides/page.tsx',
      'app/(private)/layout.tsx',
      'app/(private)/loading.tsx',
      'app/(private)/checkout/page.tsx',
      'app/(private)/orders/page.tsx',
      'app/(private)/orders/[id]/page.tsx',
      'app/(private)/account/page.tsx',
    ];
    for (const rel of requiredFiles) {
      assert.ok(fs.existsSync(path.join(CUSTOMER_WEB_DIR, rel)), `Missing file: ${rel}`);
    }

    const proxyContent = fs.readFileSync(path.join(CUSTOMER_WEB_DIR, 'proxy.ts'), 'utf8');
    assert.match(proxyContent, /allgo_session_customer/);
    assert.match(proxyContent, /\/checkout/);
    assert.match(proxyContent, /\/orders/);
    assert.match(proxyContent, /\/account/);

    const topLoaderContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'components/TopLoader.tsx'),
      'utf8',
    );
    assert.match(topLoaderContent, /nextjs-toploader/);
  });

  it('keeps (auth) headerless while (public) and (private) layouts render CustomerShell', () => {
    const authLayout = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(auth)/layout.tsx'),
      'utf8',
    );
    const loginContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(auth)/login/page.tsx'),
      'utf8',
    );
    const signupContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(auth)/signup/page.tsx'),
      'utf8',
    );
    assert.doesNotMatch(authLayout, /CustomerShell|CustomerHeader/);
    assert.doesNotMatch(loginContent, /CustomerShell|CustomerHeader/);
    assert.doesNotMatch(signupContent, /CustomerShell|CustomerHeader/);
    assert.match(loginContent, /AllGoAuthPortal/);
    assert.match(signupContent, /AllGoAuthPortal/);

    const publicLayout = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(public)/layout.tsx'),
      'utf8',
    );
    const privateLayout = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(private)/layout.tsx'),
      'utf8',
    );
    const shellContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'components/CustomerShell.tsx'),
      'utf8',
    );
    assert.match(publicLayout, /CustomerShell/);
    assert.match(privateLayout, /CustomerShell/);
    assert.match(privateLayout, /redirect\('\/login'\)/);
    assert.match(shellContent, /CustomerHeader/);
    assert.match(shellContent, /CustomerFooter/);
    assert.match(shellContent, /CustomerBottomNav/);
    assert.ok(fs.existsSync(path.join(CUSTOMER_WEB_DIR, 'components/CustomerBottomNav.tsx')));
  });

  it('contains no Sparkles icons and no hardcoded static raster/svg image URLs', () => {
    const files = [
      ...walkTsxFiles(path.join(CUSTOMER_WEB_DIR, 'app')),
      ...walkTsxFiles(path.join(CUSTOMER_WEB_DIR, 'components')),
      ...walkTsxFiles(path.join(CUSTOMER_WEB_DIR, 'lib')),
    ];
    const staticAssetPattern =
      /["'`](?:\/|\.?\.?\/|https?:\/\/)[^"'`]*\.(png|jpe?g|webp|gif|svg)["'`]/i;
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const relPath = path.relative(ROOT_DIR, file);
      assert.doesNotMatch(content, /SparklesIcon/, `SparklesIcon must not be used in ${relPath}`);
      if (relPath !== 'apps/customer-web/components/DbMediaImage.tsx') {
        assert.doesNotMatch(
          content,
          staticAssetPattern,
          `Hardcoded static image found in ${relPath}`,
        );
      }
    }

    const dbMediaContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'components/DbMediaImage.tsx'),
      'utf8',
    );
    assert.match(dbMediaContent, /resolveDbImageUrl/);
    assert.match(dbMediaContent, /API_BASE/);
  });

  it('wires customerApi to verified backend endpoints and HTTP methods', () => {
    const apiContent = fs.readFileSync(path.join(CUSTOMER_WEB_DIR, 'lib/api.ts'), 'utf8');
    assert.match(apiContent, /client\.put<any>\(`\/v1\/cart\/items\//);
    assert.doesNotMatch(apiContent, /client\.patch<any>\(`\/v1\/cart\/items\//);
    assert.match(apiContent, /\/v1\/checkout\/place-order/);
    assert.doesNotMatch(apiContent, /\/v1\/orders\/place/);
    assert.match(apiContent, /\/v1\/checkout\/estimate/);
    assert.match(apiContent, /\/v1\/checkout\/promotions/);
    assert.match(apiContent, /\/v1\/rides\/fare-estimate/);
    assert.match(apiContent, /pickupLocation/);
    assert.match(apiContent, /dropoffLocation/);
    assert.match(apiContent, /GROCERY_STORE/);
    assert.match(apiContent, /HOME_SELLER/);
  });

  it('reads nested pricing and order fields accurately in checkout and order tracking pages', () => {
    const checkoutContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(private)/checkout/page.tsx'),
      'utf8',
    );
    assert.match(checkoutContent, /estimate\?\.pricing/);
    assert.match(checkoutContent, /finalPayableAmountInr/);
    assert.match(checkoutContent, /getEligiblePromotions/);

    const orderDetailContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(private)/orders/[id]/page.tsx'),
      'utf8',
    );
    assert.match(orderDetailContent, /order\?\.pricing/);
    assert.match(orderDetailContent, /order\.delivery\?\.deliveryPin/);
    assert.match(orderDetailContent, /totalPayableInr/);
    assert.match(orderDetailContent, /Awaiting Payment/);
  });

  it('parses nested discovery search & flat suggestion responses and separates Rides vs Food modes', () => {
    const homeContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(public)/page.tsx'),
      'utf8',
    );
    assert.match(homeContent, /res\?\.results\?\.outlets/);
    assert.match(homeContent, /res\?\.results\?\.items/);

    const searchContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(public)/search/page.tsx'),
      'utf8',
    );
    assert.match(searchContent, /res\?\.results\?\.outlets/);
    assert.match(searchContent, /res\?\.results\?\.items/);

    const headerContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'components/CustomerHeader.tsx'),
      'utf8',
    );
    assert.match(headerContent, /res\?\.suggestions/);
    assert.match(headerContent, /s\.type === 'OUTLET'/);
    assert.match(headerContent, /s\.type === 'ITEM'/);
    assert.match(headerContent, /Book Ride/);
    assert.match(headerContent, /Food &amp; Mart/);

    const ridesContent = fs.readFileSync(
      path.join(CUSTOMER_WEB_DIR, 'app/(public)/rides/page.tsx'),
      'utf8',
    );
    assert.match(ridesContent, /extractGeocodeCoords/);
    assert.match(ridesContent, /SEARCHING_FOR_DRIVER/);
    assert.match(ridesContent, /RAPIDO_VEHICLES/);

    const authPortalContent = fs.readFileSync(
      path.join(ROOT_DIR, 'packages/ui/src/auth/AllGoAuthPortal.tsx'),
      'utf8',
    );
    assert.match(authPortalContent, /OnboardingDetailsStep/);
    assert.match(authPortalContent, /OAuthProviderIcon/);
  });
});
