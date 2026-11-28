-- ==============================================================================
-- Migration 018: Per-App Auth Policies & Per-App User Credentials (Passwords & 2FA/Two-Step)
-- ==============================================================================

-- 1. Per-App Authentication Settings (customer, merchant, partner, hub, admin)
CREATE TABLE IF NOT EXISTS app_auth_settings (
  app_id VARCHAR(64) PRIMARY KEY,
  display_name VARCHAR(128) NOT NULL,
  phone_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  password_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  otp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  oauth_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  allowed_oauth_providers JSONB NOT NULL DEFAULT '["google"]'::jsonb,
  allow_self_signup BOOLEAN NOT NULL DEFAULT TRUE,
  two_factor_policy VARCHAR(32) NOT NULL DEFAULT 'OPTIONAL',
  two_step_methods JSONB NOT NULL DEFAULT '["totp", "phone_otp", "email_otp"]'::jsonb,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_app_auth_settings_2fa_policy
    CHECK (two_factor_policy IN ('DISABLED', 'OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'))
);

INSERT INTO app_auth_settings (app_id, display_name)
VALUES
  ('customer', 'Customer App'),
  ('merchant', 'Merchant App'),
  ('partner', 'Partner App'),
  ('hub', 'Hub Operations App'),
  ('admin', 'Admin Console')
ON CONFLICT (app_id) DO NOTHING;

-- 2. Per-App User Credentials (One shared user detail in `users`, different password & 2FA per app)
CREATE TABLE IF NOT EXISTS user_app_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  app_id VARCHAR(64) NOT NULL,
  password_hash TEXT,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_method VARCHAR(32),
  two_factor_secret_encrypted TEXT,
  two_factor_backup_codes_hash JSONB NOT NULL DEFAULT '[]'::jsonb,
  two_factor_enabled_at TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  last_login_method VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, app_id),
  CONSTRAINT chk_user_app_two_factor_method
    CHECK (two_factor_method IS NULL OR two_factor_method IN ('TOTP', 'PHONE_OTP', 'EMAIL_OTP'))
);

CREATE INDEX IF NOT EXISTS idx_user_app_credentials_user_id ON user_app_credentials (user_id);
CREATE INDEX IF NOT EXISTS idx_user_app_credentials_app_id ON user_app_credentials (app_id);

-- 3. Extend users table with preferred two_factor_method for default/legacy fallback
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS two_factor_method VARCHAR(32);

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS chk_users_two_factor_method;

ALTER TABLE users
  ADD CONSTRAINT chk_users_two_factor_method
  CHECK (two_factor_method IS NULL OR two_factor_method IN ('TOTP', 'PHONE_OTP', 'EMAIL_OTP'));
