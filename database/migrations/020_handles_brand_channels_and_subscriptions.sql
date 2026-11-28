-- ==============================================================================
-- Migration 020: User Handles, Brand Channels (Merchants/Outlets) & Subscriptions
-- ==============================================================================

-- 1. Extend users table for @handles, public profile bio/banner & auto-generated name flag
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS handle VARCHAR(40),
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS banner_url TEXT,
  ADD COLUMN IF NOT EXISTS is_public_profile BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS is_auto_name BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_handle_lower_unique
  ON users (LOWER(handle))
  WHERE handle IS NOT NULL;

-- 2. Extend merchants table for Brand / Company / Channel identity
ALTER TABLE merchants
  ADD COLUMN IF NOT EXISTS handle VARCHAR(40),
  ADD COLUMN IF NOT EXISTS brand_tagline VARCHAR(160),
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS banner_url TEXT,
  ADD COLUMN IF NOT EXISTS website_url TEXT,
  ADD COLUMN IF NOT EXISTS social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS category_tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS subscriber_count INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_merchants_handle_lower_unique
  ON merchants (LOWER(handle))
  WHERE handle IS NOT NULL;

-- 3. Extend outlets table for Store-level @handles, description & subscriber count
ALTER TABLE outlets
  ADD COLUMN IF NOT EXISTS handle VARCHAR(40),
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS banner_url TEXT,
  ADD COLUMN IF NOT EXISTS subscriber_count INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_outlets_handle_lower_unique
  ON outlets (LOWER(handle))
  WHERE handle IS NOT NULL;

-- 4. YouTube-style customer_subscriptions table (supports Brand/Merchant & Store/Outlet)
CREATE TABLE IF NOT EXISTS customer_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type VARCHAR(16) NOT NULL CHECK (target_type IN ('MERCHANT', 'OUTLET')),
  merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
  outlet_id UUID REFERENCES outlets(id) ON DELETE CASCADE,
  notification_level VARCHAR(16) NOT NULL DEFAULT 'ALL' CHECK (notification_level IN ('ALL', 'OFFERS', 'NONE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_sub_target CHECK (
    (target_type = 'MERCHANT' AND merchant_id IS NOT NULL AND outlet_id IS NULL) OR
    (target_type = 'OUTLET' AND outlet_id IS NOT NULL AND merchant_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sub_customer_merchant
  ON customer_subscriptions (customer_id, merchant_id)
  WHERE merchant_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_sub_customer_outlet
  ON customer_subscriptions (customer_id, outlet_id)
  WHERE outlet_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sub_customer_created
  ON customer_subscriptions (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sub_merchant
  ON customer_subscriptions (merchant_id)
  WHERE merchant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sub_outlet
  ON customer_subscriptions (outlet_id)
  WHERE outlet_id IS NOT NULL;

-- 5. Backfill handles for existing users, merchants, and outlets without one
UPDATE users
SET handle = LEFT(
  COALESCE(
    NULLIF(TRIM(BOTH '-' FROM REGEXP_REPLACE(LOWER(COALESCE(full_name, 'user')), '[^a-z0-9]+', '-', 'g')), ''),
    'user'
  ),
  28
) || '-' || SUBSTR(REPLACE(id::text, '-', ''), 1, 6)
WHERE handle IS NULL;

UPDATE merchants
SET handle = LEFT(
  COALESCE(
    NULLIF(TRIM(BOTH '-' FROM REGEXP_REPLACE(LOWER(COALESCE(trade_name, business_name, 'brand')), '[^a-z0-9]+', '-', 'g')), ''),
    'brand'
  ),
  28
) || '-' || SUBSTR(REPLACE(id::text, '-', ''), 1, 6)
WHERE handle IS NULL;

UPDATE outlets
SET handle = LEFT(
  COALESCE(
    NULLIF(TRIM(BOTH '-' FROM REGEXP_REPLACE(LOWER(COALESCE(outlet_name, 'store')), '[^a-z0-9]+', '-', 'g')), ''),
    'store'
  ),
  28
) || '-' || SUBSTR(REPLACE(id::text, '-', ''), 1, 6)
WHERE handle IS NULL;

-- 6. Migrate existing customer_favorite_outlets rows into customer_subscriptions
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'customer_favorite_outlets'
  ) THEN
    INSERT INTO customer_subscriptions (customer_id, target_type, outlet_id, notification_level, created_at)
    SELECT f.customer_id, 'OUTLET', f.outlet_id, 'ALL', COALESCE(f.created_at, NOW())
    FROM customer_favorite_outlets f
    JOIN users u ON u.id = f.customer_id
    JOIN outlets o ON o.id = f.outlet_id
    ON CONFLICT DO NOTHING;

    UPDATE outlets o
    SET subscriber_count = sub.cnt
    FROM (
      SELECT outlet_id, COUNT(*)::int AS cnt
      FROM customer_subscriptions
      WHERE outlet_id IS NOT NULL
      GROUP BY outlet_id
    ) sub
    WHERE o.id = sub.outlet_id;
  END IF;
END $$;
