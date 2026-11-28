-- ==============================================================================
-- Migration 019: Known Devices, Device Trust & Auth Security Events
-- ==============================================================================

ALTER TABLE devices
  ADD COLUMN IF NOT EXISTS app_id VARCHAR(64) NOT NULL DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS is_trusted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS trusted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_devices_user_trusted
  ON devices (user_id, is_trusted)
  WHERE is_trusted = TRUE;

ALTER TABLE auth_settings
  ADD COLUMN IF NOT EXISTS require_2fa_on_new_device BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS trusted_device_ttl_days INTEGER NOT NULL DEFAULT 30;

CREATE TABLE IF NOT EXISTS auth_security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  app_id VARCHAR(64) NOT NULL DEFAULT 'default',
  device_id VARCHAR(255),
  event_type VARCHAR(64) NOT NULL,
  ip_address VARCHAR(64),
  user_agent TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_security_events_user_created
  ON auth_security_events (user_id, created_at DESC);
