import { BadRequestException, NotFoundException } from '@nestjs/common';
import { normalizeHandleInput } from '../../common/utils/name-generator.js';
import { DatabaseService } from '../../database/database.service.js';

export type SubscriptionTargetType = 'MERCHANT' | 'OUTLET';
export type NotificationLevel = 'ALL' | 'OFFERS' | 'NONE';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertValidUuid(id: string, label = 'targetId'): void {
  if (!id || !UUID_RE.test(id.trim())) {
    throw new BadRequestException(`Invalid ${label}.`);
  }
}

async function syncSubscriberCount(
  db: DatabaseService,
  targetType: SubscriptionTargetType,
  targetId: string,
): Promise<number> {
  if (targetType === 'MERCHANT') {
    const cntRes = await db.query(
      `SELECT COUNT(*)::int AS cnt FROM customer_subscriptions WHERE merchant_id = $1;`,
      [targetId],
    );
    const count = Number(cntRes.rows[0]?.cnt || 0);
    await db.query(`UPDATE merchants SET subscriber_count = $2 WHERE id = $1;`, [targetId, count]);
    return count;
  }
  const cntRes = await db.query(
    `SELECT COUNT(*)::int AS cnt FROM customer_subscriptions WHERE outlet_id = $1;`,
    [targetId],
  );
  const count = Number(cntRes.rows[0]?.cnt || 0);
  await db.query(`UPDATE outlets SET subscriber_count = $2 WHERE id = $1;`, [targetId, count]);
  return count;
}

export async function resolveHandleEntity(db: DatabaseService, rawHandle: string) {
  const handle = normalizeHandleInput(rawHandle);
  if (!handle) {
    throw new NotFoundException('Handle not found.');
  }

  const merchantRes = await db.query(
    `SELECT id, COALESCE(trade_name, business_name) AS name, handle, logo_url, is_verified, subscriber_count
     FROM merchants
     WHERE LOWER(handle) = LOWER($1)
     LIMIT 1;`,
    [handle],
  );
  if (merchantRes.rows.length > 0) {
    const m = merchantRes.rows[0];
    return {
      type: 'BRAND' as const,
      id: m.id,
      handle: m.handle,
      name: m.name,
      avatarUrl: m.logo_url || null,
      isVerified: Boolean(m.is_verified),
      subscriberCount: Number(m.subscriber_count || 0),
    };
  }

  const outletRes = await db.query(
    `SELECT o.id, o.outlet_name AS name, o.handle, o.subscriber_count,
            m.id AS merchant_id, m.logo_url, m.is_verified
     FROM outlets o
     JOIN merchants m ON m.id = o.merchant_id
     WHERE LOWER(o.handle) = LOWER($1)
     LIMIT 1;`,
    [handle],
  );
  if (outletRes.rows.length > 0) {
    const o = outletRes.rows[0];
    return {
      type: 'OUTLET' as const,
      id: o.id,
      merchantId: o.merchant_id,
      handle: o.handle,
      name: o.name,
      avatarUrl: o.logo_url || null,
      isVerified: Boolean(o.is_verified),
      subscriberCount: Number(o.subscriber_count || 0),
    };
  }

  const userRes = await db.query(
    `SELECT id, full_name AS name, handle, avatar_url, is_public_profile
     FROM users
     WHERE LOWER(handle) = LOWER($1) AND status = 'ACTIVE'
     LIMIT 1;`,
    [handle],
  );
  if (userRes.rows.length > 0) {
    const u = userRes.rows[0];
    return {
      type: 'USER' as const,
      id: u.id,
      handle: u.handle,
      name: u.name || 'AllGo Member',
      avatarUrl: u.avatar_url || null,
      isPublicProfile: u.is_public_profile ?? true,
    };
  }

  throw new NotFoundException(`No brand, store, or user found for @${handle}.`);
}

export async function getChannelByHandle(
  db: DatabaseService,
  rawHandle: string,
  viewerUserId?: string,
) {
  const handle = normalizeHandleInput(rawHandle);
  if (!handle) {
    throw new NotFoundException('Channel not found.');
  }

  const merchantRes = await db.query(
    `SELECT id, business_name, trade_name, handle, brand_tagline, description,
            logo_url, banner_url, website_url, social_links, category_tags,
            is_verified, subscriber_count, merchant_type, created_at
     FROM merchants
     WHERE LOWER(handle) = LOWER($1)
     LIMIT 1;`,
    [handle],
  );

  if (merchantRes.rows.length > 0) {
    const m = merchantRes.rows[0];
    const outletsRes = await db.query(
      `SELECT o.id, o.outlet_name, o.handle, o.description, o.address_line1, o.address_line2,
              o.postal_code, o.is_open, o.default_prep_time_minutes, o.packaging_fee_inr,
              o.phone, o.subscriber_count,
              ST_Y(o.location::geometry) AS latitude,
              ST_X(o.location::geometry) AS longitude
       FROM outlets o
       WHERE o.merchant_id = $1
         AND COALESCE(o.outlet_status, 'ACTIVE') = 'ACTIVE'
       ORDER BY o.is_open DESC, o.created_at ASC;`,
      [m.id],
    );

    const itemsRes = await db.query(
      `SELECT i.id, i.name, i.description, i.base_price_inr, i.is_veg, i.image_url,
              cat.name AS category_name, c.vertical_type,
              o.id AS outlet_id, o.outlet_name, o.handle AS outlet_handle
       FROM items i
       JOIN categories cat ON cat.id = i.category_id
       JOIN catalogs c ON c.id = cat.catalog_id
       JOIN outlets o ON o.id = c.outlet_id
       WHERE o.merchant_id = $1
         AND i.is_active = TRUE
         AND i.deleted_at IS NULL
         AND COALESCE(o.outlet_status, 'ACTIVE') = 'ACTIVE'
       ORDER BY i.created_at DESC
       LIMIT 36;`,
      [m.id],
    );

    let subscription: { isSubscribed: boolean; notificationLevel: NotificationLevel } = {
      isSubscribed: false,
      notificationLevel: 'NONE',
    };
    if (viewerUserId) {
      const subRes = await db.query(
        `SELECT notification_level
         FROM customer_subscriptions
         WHERE customer_id = $1 AND merchant_id = $2
         LIMIT 1;`,
        [viewerUserId, m.id],
      );
      if (subRes.rows.length > 0) {
        subscription = {
          isSubscribed: true,
          notificationLevel: subRes.rows[0].notification_level || 'ALL',
        };
      }
    }

    return {
      channelType: 'BRAND' as const,
      id: m.id,
      name: m.trade_name || m.business_name,
      businessName: m.business_name,
      handle: m.handle,
      tagline: m.brand_tagline || null,
      description: m.description || null,
      logoUrl: m.logo_url || null,
      bannerUrl: m.banner_url || null,
      websiteUrl: m.website_url || null,
      socialLinks: m.social_links || {},
      categoryTags: Array.isArray(m.category_tags) ? m.category_tags : [],
      merchantType: m.merchant_type,
      isVerified: Boolean(m.is_verified),
      subscriberCount: Number(m.subscriber_count || 0),
      joinedAt: m.created_at,
      subscription,
      outlets: outletsRes.rows.map((o: any) => ({
        id: o.id,
        name: o.outlet_name,
        handle: o.handle,
        description: o.description || null,
        address: [o.address_line1, o.address_line2, o.postal_code].filter(Boolean).join(', '),
        isOpen: Boolean(o.is_open),
        prepTimeMinutes: Number(o.default_prep_time_minutes || 15),
        packagingFeeInr: Number(o.packaging_fee_inr || 0),
        phone: o.phone,
        subscriberCount: Number(o.subscriber_count || 0),
        latitude: o.latitude,
        longitude: o.longitude,
      })),
      items: itemsRes.rows.map((i: any) => ({
        id: i.id,
        name: i.name,
        description: i.description,
        priceInr: Number(i.base_price_inr || 0),
        isVeg: Boolean(i.is_veg),
        imageUrl: i.image_url || null,
        categoryName: i.category_name,
        verticalType: i.vertical_type,
        outletId: i.outlet_id,
        outletName: i.outlet_name,
        outletHandle: i.outlet_handle,
      })),
    };
  }

  // Fallback: check if handle belongs to an individual Outlet
  const outletRes = await db.query(
    `SELECT o.id, o.merchant_id, o.outlet_name, o.handle, o.description, o.banner_url,
            o.address_line1, o.address_line2, o.postal_code, o.is_open,
            o.default_prep_time_minutes, o.packaging_fee_inr, o.phone, o.subscriber_count, o.created_at,
            ST_Y(o.location::geometry) AS latitude,
            ST_X(o.location::geometry) AS longitude,
            m.business_name, m.trade_name, m.handle AS merchant_handle, m.brand_tagline,
            m.description AS merchant_description, m.logo_url, m.banner_url AS merchant_banner_url,
            m.website_url, m.social_links, m.category_tags, m.is_verified, m.merchant_type
     FROM outlets o
     JOIN merchants m ON m.id = o.merchant_id
     WHERE LOWER(o.handle) = LOWER($1)
     LIMIT 1;`,
    [handle],
  );

  if (outletRes.rows.length === 0) {
    throw new NotFoundException(`Channel @${handle} not found.`);
  }

  const o = outletRes.rows[0];
  const itemsRes = await db.query(
    `SELECT i.id, i.name, i.description, i.base_price_inr, i.is_veg, i.image_url,
            cat.name AS category_name, c.vertical_type
     FROM items i
     JOIN categories cat ON cat.id = i.category_id
     JOIN catalogs c ON c.id = cat.catalog_id
     WHERE c.outlet_id = $1
       AND i.is_active = TRUE
       AND i.deleted_at IS NULL
     ORDER BY i.created_at DESC
     LIMIT 40;`,
    [o.id],
  );

  let subscription: { isSubscribed: boolean; notificationLevel: NotificationLevel } = {
    isSubscribed: false,
    notificationLevel: 'NONE',
  };
  if (viewerUserId) {
    const subRes = await db.query(
      `SELECT notification_level
       FROM customer_subscriptions
       WHERE customer_id = $1 AND outlet_id = $2
       LIMIT 1;`,
      [viewerUserId, o.id],
    );
    if (subRes.rows.length > 0) {
      subscription = {
        isSubscribed: true,
        notificationLevel: subRes.rows[0].notification_level || 'ALL',
      };
    }
  }

  return {
    channelType: 'OUTLET' as const,
    id: o.id,
    merchantId: o.merchant_id,
    merchantHandle: o.merchant_handle,
    merchantName: o.trade_name || o.business_name,
    name: o.outlet_name,
    businessName: o.business_name,
    handle: o.handle,
    tagline: o.brand_tagline || null,
    description: o.description || o.merchant_description || null,
    logoUrl: o.logo_url || null,
    bannerUrl: o.banner_url || o.merchant_banner_url || null,
    websiteUrl: o.website_url || null,
    socialLinks: o.social_links || {},
    categoryTags: Array.isArray(o.category_tags) ? o.category_tags : [],
    merchantType: o.merchant_type,
    isVerified: Boolean(o.is_verified),
    subscriberCount: Number(o.subscriber_count || 0),
    joinedAt: o.created_at,
    subscription,
    outlets: [
      {
        id: o.id,
        name: o.outlet_name,
        handle: o.handle,
        description: o.description || null,
        address: [o.address_line1, o.address_line2, o.postal_code].filter(Boolean).join(', '),
        isOpen: Boolean(o.is_open),
        prepTimeMinutes: Number(o.default_prep_time_minutes || 15),
        packagingFeeInr: Number(o.packaging_fee_inr || 0),
        phone: o.phone,
        subscriberCount: Number(o.subscriber_count || 0),
        latitude: o.latitude,
        longitude: o.longitude,
      },
    ],
    items: itemsRes.rows.map((i: any) => ({
      id: i.id,
      name: i.name,
      description: i.description,
      priceInr: Number(i.base_price_inr || 0),
      isVeg: Boolean(i.is_veg),
      imageUrl: i.image_url || null,
      categoryName: i.category_name,
      verticalType: i.vertical_type,
      outletId: o.id,
      outletName: o.outlet_name,
      outletHandle: o.handle,
    })),
  };
}

export async function subscribeToChannel(
  db: DatabaseService,
  customerId: string,
  input: {
    targetType: SubscriptionTargetType;
    targetId: string;
    notificationLevel?: NotificationLevel;
  },
) {
  const targetType = input.targetType;
  if (targetType !== 'MERCHANT' && targetType !== 'OUTLET') {
    throw new BadRequestException('targetType must be MERCHANT or OUTLET.');
  }
  assertValidUuid(input.targetId, 'targetId');
  const notificationLevel: NotificationLevel =
    input.notificationLevel && ['ALL', 'OFFERS', 'NONE'].includes(input.notificationLevel)
      ? input.notificationLevel
      : 'ALL';

  if (targetType === 'MERCHANT') {
    const existsRes = await db.query(`SELECT id FROM merchants WHERE id = $1 LIMIT 1;`, [
      input.targetId,
    ]);
    if (existsRes.rows.length === 0) {
      throw new NotFoundException('Brand channel not found.');
    }
    await db.query(
      `INSERT INTO customer_subscriptions (customer_id, target_type, merchant_id, notification_level)
       VALUES ($1, 'MERCHANT', $2, $3)
       ON CONFLICT (customer_id, merchant_id) WHERE merchant_id IS NOT NULL
       DO UPDATE SET notification_level = EXCLUDED.notification_level, updated_at = NOW();`,
      [customerId, input.targetId, notificationLevel],
    );
  } else {
    const existsRes = await db.query(`SELECT id FROM outlets WHERE id = $1 LIMIT 1;`, [
      input.targetId,
    ]);
    if (existsRes.rows.length === 0) {
      throw new NotFoundException('Store outlet not found.');
    }
    await db.query(
      `INSERT INTO customer_subscriptions (customer_id, target_type, outlet_id, notification_level)
       VALUES ($1, 'OUTLET', $2, $3)
       ON CONFLICT (customer_id, outlet_id) WHERE outlet_id IS NOT NULL
       DO UPDATE SET notification_level = EXCLUDED.notification_level, updated_at = NOW();`,
      [customerId, input.targetId, notificationLevel],
    );
  }

  const subscriberCount = await syncSubscriberCount(db, targetType, input.targetId);
  return {
    isSubscribed: true,
    targetType,
    targetId: input.targetId,
    notificationLevel,
    subscriberCount,
  };
}

export async function unsubscribeFromChannel(
  db: DatabaseService,
  customerId: string,
  targetId: string,
) {
  assertValidUuid(targetId, 'targetId');
  const existing = await db.query(
    `SELECT id, target_type, merchant_id, outlet_id
     FROM customer_subscriptions
     WHERE customer_id = $1 AND (merchant_id = $2 OR outlet_id = $2);`,
    [customerId, targetId],
  );

  let subscriberCount = 0;
  let targetType: SubscriptionTargetType = 'OUTLET';
  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    targetType = row.target_type;
    await db.query(`DELETE FROM customer_subscriptions WHERE id = $1;`, [row.id]);
    subscriberCount = await syncSubscriberCount(db, targetType, targetId);
  }

  return {
    isSubscribed: false,
    targetType,
    targetId,
    notificationLevel: 'NONE' as NotificationLevel,
    subscriberCount,
  };
}

export async function updateSubscriptionNotifications(
  db: DatabaseService,
  customerId: string,
  targetId: string,
  notificationLevel: NotificationLevel,
) {
  assertValidUuid(targetId, 'targetId');
  if (!['ALL', 'OFFERS', 'NONE'].includes(notificationLevel)) {
    throw new BadRequestException('notificationLevel must be ALL, OFFERS, or NONE.');
  }

  const res = await db.query(
    `UPDATE customer_subscriptions
     SET notification_level = $3, updated_at = NOW()
     WHERE customer_id = $1 AND (merchant_id = $2 OR outlet_id = $2)
     RETURNING target_type, notification_level;`,
    [customerId, targetId, notificationLevel],
  );

  if (res.rows.length === 0) {
    throw new NotFoundException('Subscription not found.');
  }

  return {
    isSubscribed: true,
    targetId,
    targetType: res.rows[0].target_type,
    notificationLevel: res.rows[0].notification_level,
  };
}

export async function listCustomerSubscriptions(db: DatabaseService, customerId: string) {
  try {
    const res = await db.query(
      `SELECT cs.id, cs.target_type, cs.merchant_id, cs.outlet_id, cs.notification_level, cs.created_at,
              COALESCE(m.trade_name, m.business_name, om.trade_name, om.business_name) AS brand_name,
              COALESCE(o.outlet_name, m.trade_name, m.business_name) AS name,
              COALESCE(m.handle, o.handle) AS handle,
              COALESCE(m.logo_url, om.logo_url) AS logo_url,
              COALESCE(o.banner_url, m.banner_url, om.banner_url) AS banner_url,
              COALESCE(m.brand_tagline, om.brand_tagline) AS tagline,
              COALESCE(m.is_verified, om.is_verified, FALSE) AS is_verified,
              COALESCE(m.subscriber_count, o.subscriber_count, 0) AS subscriber_count,
              COALESCE(o.is_open, TRUE) AS is_open,
              COALESCE(o.id, (SELECT id FROM outlets WHERE merchant_id = m.id ORDER BY is_open DESC, created_at ASC LIMIT 1)) AS primary_outlet_id
       FROM customer_subscriptions cs
       LEFT JOIN merchants m ON m.id = cs.merchant_id
       LEFT JOIN outlets o ON o.id = cs.outlet_id
       LEFT JOIN merchants om ON om.id = o.merchant_id
       WHERE cs.customer_id = $1
       ORDER BY cs.created_at DESC;`,
      [customerId],
    );

    return res.rows.map((r: any) => ({
      id: r.id,
      targetType: r.target_type,
      targetId: r.target_type === 'MERCHANT' ? r.merchant_id : r.outlet_id,
      primaryOutletId: r.primary_outlet_id || null,
      name: r.name,
      brandName: r.brand_name,
      handle: r.handle,
      logoUrl: r.logo_url || null,
      bannerUrl: r.banner_url || null,
      tagline: r.tagline || null,
      isVerified: Boolean(r.is_verified),
      subscriberCount: Number(r.subscriber_count || 0),
      isOpen: Boolean(r.is_open),
      notificationLevel: r.notification_level || 'ALL',
      subscribedAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

export async function getCustomerSubscriptionsFeed(
  db: DatabaseService,
  customerId: string,
  options: { channelId?: string; verticalType?: string; limit?: number } = {},
) {
  const limit = Math.min(60, Math.max(1, options.limit || 30));
  try {
    const params: any[] = [customerId];
    let filterSql = '';

    if (options.channelId) {
      params.push(options.channelId);
      filterSql += ` AND (o.id = $${params.length} OR o.merchant_id = $${params.length})`;
    }
    if (options.verticalType) {
      params.push(options.verticalType);
      filterSql += ` AND c.vertical_type = $${params.length}`;
    }

    params.push(limit);

    const res = await db.query(
      `SELECT * FROM (
         SELECT DISTINCT ON (i.id)
                i.id, i.name, i.description, i.base_price_inr, i.is_veg, i.image_url, i.created_at,
                cat.name AS category_name, c.vertical_type,
                o.id AS outlet_id, o.outlet_name, o.handle AS outlet_handle, o.is_open,
                m.id AS merchant_id, COALESCE(m.trade_name, m.business_name) AS brand_name,
                m.handle AS merchant_handle, m.logo_url, m.is_verified
         FROM customer_subscriptions cs
         JOIN outlets o ON (cs.outlet_id = o.id OR cs.merchant_id = o.merchant_id)
         JOIN merchants m ON m.id = o.merchant_id
         JOIN catalogs c ON c.outlet_id = o.id
         JOIN categories cat ON cat.catalog_id = c.id
         JOIN items i ON i.category_id = cat.id
         WHERE cs.customer_id = $1
           AND i.is_active = TRUE
           AND i.deleted_at IS NULL
           AND COALESCE(o.outlet_status, 'ACTIVE') = 'ACTIVE'
           ${filterSql}
         ORDER BY i.id, i.created_at DESC
       ) sub
       ORDER BY sub.created_at DESC
       LIMIT $${params.length};`,
      params,
    );

    const items = res.rows
      .map((r: any) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        priceInr: Number(r.base_price_inr || 0),
        isVeg: Boolean(r.is_veg),
        imageUrl: r.image_url || null,
        categoryName: r.category_name,
        verticalType: r.vertical_type,
        outletId: r.outlet_id,
        outletName: r.outlet_name,
        outletHandle: r.outlet_handle,
        isOpen: Boolean(r.is_open),
        merchantId: r.merchant_id,
        brandName: r.brand_name,
        merchantHandle: r.merchant_handle,
        logoUrl: r.logo_url || null,
        isVerified: Boolean(r.is_verified),
        createdAt: r.created_at,
      }))
      .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return { items };
  } catch {
    return { items: [] };
  }
}
