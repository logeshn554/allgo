import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getChannelByHandle,
  getCustomerSubscriptionsFeed,
  resolveHandleEntity,
  subscribeToChannel,
  unsubscribeFromChannel,
  updateSubscriptionNotifications,
} from '../dist/discovery/data/discovery.channels.js';
import { UsersService } from '../dist/users/users.service.js';

const MERCHANT_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';

test('resolveHandleEntity resolves BRAND, OUTLET, USER, and throws 404 when missing', async () => {
  const dbBrand = {
    query: async (sql) => {
      if (sql.includes('FROM merchants')) {
        return {
          rows: [
            {
              id: MERCHANT_ID,
              name: 'Spice Garden',
              handle: 'spice-garden',
              logo_url: 'https://cdn.example/logo.png',
              is_verified: true,
              subscriber_count: 42,
            },
          ],
        };
      }
      return { rows: [] };
    },
  };
  const brand = await resolveHandleEntity(dbBrand, '@Spice-Garden');
  assert.equal(brand.type, 'BRAND');
  assert.equal(brand.handle, 'spice-garden');
  assert.equal(brand.subscriberCount, 42);

  const dbUser = {
    query: async (sql) => {
      if (sql.includes('FROM users')) {
        return {
          rows: [
            {
              id: USER_ID,
              name: 'Swift Panda 4821',
              handle: 'swift-panda-4821',
              avatar_url: null,
              is_public_profile: true,
            },
          ],
        };
      }
      return { rows: [] };
    },
  };
  const user = await resolveHandleEntity(dbUser, '@swift-panda-4821');
  assert.equal(user.type, 'USER');
  assert.equal(user.name, 'Swift Panda 4821');

  const dbEmpty = { query: async () => ({ rows: [] }) };
  await assert.rejects(
    () => resolveHandleEntity(dbEmpty, 'missing-handle'),
    /No brand, store, or user found/i,
  );
});

test('getChannelByHandle returns BRAND channel with outlets, items, and viewer subscription', async () => {
  const db = {
    query: async (sql) => {
      if (sql.includes('FROM merchants')) {
        return {
          rows: [
            {
              id: MERCHANT_ID,
              business_name: 'Spice Garden Pvt Ltd',
              trade_name: 'Spice Garden',
              handle: 'spice-garden',
              brand_tagline: 'Fresh South Indian',
              description: 'Family recipes since 1998',
              logo_url: null,
              banner_url: null,
              website_url: 'https://spicegarden.in',
              social_links: {},
              category_tags: ['South Indian'],
              is_verified: true,
              subscriber_count: 15,
              merchant_type: 'RESTAURANT',
              created_at: '2026-01-01T00:00:00Z',
            },
          ],
        };
      }
      if (sql.includes('FROM outlets o')) {
        return {
          rows: [
            {
              id: OUTLET_ID,
              outlet_name: 'Spice Garden Anna Nagar',
              handle: 'spice-garden-anna-nagar',
              description: null,
              address_line1: '12 2nd Ave',
              address_line2: null,
              postal_code: '600040',
              is_open: true,
              default_prep_time_minutes: 20,
              packaging_fee_inr: 15,
              phone: '+919876543210',
              subscriber_count: 5,
              latitude: 13.08,
              longitude: 80.21,
            },
          ],
        };
      }
      if (sql.includes('FROM items i')) {
        return {
          rows: [
            {
              id: 'item-1',
              name: 'Masala Dosa',
              description: 'Crispy dosa',
              base_price_inr: 120,
              is_veg: true,
              image_url: null,
              category_name: 'Tiffin',
              vertical_type: 'FOOD',
              outlet_id: OUTLET_ID,
              outlet_name: 'Spice Garden Anna Nagar',
              outlet_handle: 'spice-garden-anna-nagar',
            },
          ],
        };
      }
      if (sql.includes('FROM customer_subscriptions')) {
        return { rows: [{ notification_level: 'OFFERS' }] };
      }
      return { rows: [] };
    },
  };

  const ch = await getChannelByHandle(db, '@spice-garden', USER_ID);
  assert.equal(ch.channelType, 'BRAND');
  assert.equal(ch.outlets.length, 1);
  assert.equal(ch.items.length, 1);
  assert.deepEqual(ch.subscription, { isSubscribed: true, notificationLevel: 'OFFERS' });
});

test('subscribeToChannel validates UUIDs, checks target existence, and syncs subscriber_count', async () => {
  const calls = [];
  const db = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql.startsWith('SELECT id FROM merchants')) {
        return { rows: params[0] === MERCHANT_ID ? [{ id: MERCHANT_ID }] : [] };
      }
      if (sql.startsWith('SELECT COUNT')) {
        return { rows: [{ cnt: 7 }] };
      }
      return { rows: [] };
    },
  };

  await assert.rejects(
    () =>
      subscribeToChannel(db, USER_ID, {
        targetType: 'MERCHANT',
        targetId: 'not-a-uuid',
      }),
    /Invalid targetId/i,
  );

  await assert.rejects(
    () =>
      subscribeToChannel(db, USER_ID, {
        targetType: 'MERCHANT',
        targetId: '99999999-9999-4999-8999-999999999999',
      }),
    /not found/i,
  );

  const res = await subscribeToChannel(db, USER_ID, {
    targetType: 'MERCHANT',
    targetId: MERCHANT_ID,
    notificationLevel: 'ALL',
  });
  assert.equal(res.isSubscribed, true);
  assert.equal(res.subscriberCount, 7);
  assert.ok(calls.some((c) => c.sql.includes('UPDATE merchants SET subscriber_count')));
});

test('unsubscribeFromChannel and updateSubscriptionNotifications validate UUIDs and handle missing rows', async () => {
  const db = {
    query: async (sql) => {
      if (sql.includes('FROM customer_subscriptions')) {
        return { rows: [{ id: 'sub-1', target_type: 'OUTLET', outlet_id: OUTLET_ID }] };
      }
      if (sql.startsWith('SELECT COUNT')) {
        return { rows: [{ cnt: 0 }] };
      }
      if (sql.startsWith('UPDATE customer_subscriptions')) {
        return { rows: [] };
      }
      return { rows: [] };
    },
  };

  await assert.rejects(() => unsubscribeFromChannel(db, USER_ID, 'bad-id'), /Invalid targetId/i);

  const unsub = await unsubscribeFromChannel(db, USER_ID, OUTLET_ID);
  assert.equal(unsub.isSubscribed, false);
  assert.equal(unsub.subscriberCount, 0);

  await assert.rejects(
    () => updateSubscriptionNotifications(db, USER_ID, OUTLET_ID, 'OFFERS'),
    /not found/i,
  );
});

test('getCustomerSubscriptionsFeed orders outer query by created_at DESC before LIMIT', async () => {
  let capturedSql = '';
  const db = {
    query: async (sql) => {
      capturedSql = sql;
      return {
        rows: [
          {
            id: 'i-new',
            name: 'New Item',
            description: 'Fresh',
            base_price_inr: 99,
            is_veg: true,
            image_url: null,
            category_name: 'Specials',
            vertical_type: 'FOOD',
            outlet_id: OUTLET_ID,
            outlet_name: 'Store A',
            outlet_handle: 'store-a',
            is_open: true,
            merchant_id: MERCHANT_ID,
            brand_name: 'Brand A',
            merchant_handle: 'brand-a',
            logo_url: null,
            is_verified: true,
            created_at: '2026-11-28T10:00:00Z',
          },
        ],
      };
    },
  };

  const feed = await getCustomerSubscriptionsFeed(db, USER_ID, { limit: 10 });
  assert.equal(feed.items.length, 1);
  assert.match(capturedSql, /ORDER BY sub\.created_at DESC\s+LIMIT/i);
});

test('UsersService checkHandleAvailability and getPublicProfileByHandle respect privacy and reserved handles', async () => {
  const db = {
    query: async (sql) => {
      if (sql.includes('full_name, handle, bio')) {
        return {
          rows: [
            {
              id: USER_ID,
              full_name: 'Private User',
              handle: 'private-user',
              bio: 'Secret bio',
              avatar_url: null,
              banner_url: null,
              is_public_profile: false,
              created_at: '2026-01-01T00:00:00Z',
            },
          ],
        };
      }
      return { rows: [] };
    },
  };

  const usersService = new UsersService(db, {});
  const reserved = await usersService.checkHandleAvailability('admin');
  assert.equal(reserved.available, false);

  const avail = await usersService.checkHandleAvailability('fresh-handle-99');
  assert.equal(avail.available, true);

  const priv = await usersService.getPublicProfileByHandle('@private-user');
  assert.equal(priv.isPublicProfile, false);
  assert.equal(priv.bio, undefined);
  assert.deepEqual(priv.subscriptions, []);
});
