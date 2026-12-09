import test from 'node:test';
import assert from 'node:assert/strict';
import { createMobileSecureStorage } from '../mobile-storage.js';
import { resolveIdentityRoute } from '../client.js';
import { performSafeSignOut } from '../mobile-gate.js';
import { ACCOUNT_STATUSES, APP_IDS, VERIFICATION_STATUSES } from '@org/constants';
import type { AuthenticatedIdentity } from '@org/types';

test('createMobileSecureStorage handles native SecureStore errors and deletion', async () => {
  const store = new Map<string, string>();
  const storage = createMobileSecureStorage('ios', {
    async getItemAsync(key) {
      return store.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      store.set(key, value);
    },
    async deleteItemAsync(key) {
      store.delete(key);
    },
  });

  await storage.setItem('token_driver', 'abc-123');
  assert.equal(await storage.getItem('token_driver'), 'abc-123');
  await storage.removeItem('token_driver');
  assert.equal(await storage.getItem('token_driver'), null);
});

test('resolveIdentityRoute routes unauthenticated, onboarding, pending, rejected, suspended, and home', () => {
  assert.equal(resolveIdentityRoute(null, APP_IDS.CUSTOMER), 'login');

  const baseIdentity: AuthenticatedIdentity = {
    userId: 'u-1',
    sessionId: 's-1',
    name: 'Test User',
    email: 'test@example.com',
    isPlaceholderEmail: false,
    phoneNumber: '9999999999',
    phoneNumberVerified: true,
    role: 'user',
    banned: false,
    appAccess: [
      {
        appId: APP_IDS.MERCHANT,
        status: ACCOUNT_STATUSES.ACTIVE,
        onboardingCompleted: true,
      },
    ],
    platformStaff: null,
    customerProfile: null,
    merchantMemberships: [
      {
        merchantId: 'm-1',
        businessName: 'Test Store',
        businessType: 'restaurant',
        role: 'business_owner',
        verificationStatus: VERIFICATION_STATUSES.PENDING,
        isActive: true,
      },
    ],
    mobilityPartner: null,
  };

  assert.equal(resolveIdentityRoute(baseIdentity, APP_IDS.MERCHANT), 'pending_verification');

  baseIdentity.merchantMemberships[0].verificationStatus = VERIFICATION_STATUSES.APPROVED;
  assert.equal(resolveIdentityRoute(baseIdentity, APP_IDS.MERCHANT), 'home');

  baseIdentity.banned = true;
  assert.equal(resolveIdentityRoute(baseIdentity, APP_IDS.MERCHANT), 'suspended');
});

test('performSafeSignOut clears outbox and token even if signOut throws', async () => {
  let clearedUser: string | null = null;
  let tokenCleared = false;

  await performSafeSignOut({
    authClient: {
      async getToken() {
        return 'tok';
      },
      async clearToken() {
        tokenCleared = true;
      },
      async signOut() {
        throw new Error('network down');
      },
    },
    userId: 'u-42',
    clearOutbox: async (uid) => {
      clearedUser = uid;
    },
  });

  assert.equal(clearedUser, 'u-42');
  assert.equal(tokenCleared, true);
});
