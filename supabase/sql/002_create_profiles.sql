-- =============================================================================
-- 002_create_profiles.sql
-- Purpose: Create public.profiles mapped 1:1 to auth.users.id with business_id
-- Safe to run in Supabase Dashboard -> SQL Editor (Idempotent & Non-Destructive)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT DEFAULT '',
  business_id UUID REFERENCES public.businesses(id) ON DELETE RESTRICT,
  role_id UUID,
  account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'inactive', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Non-destructively ensure columns exist if profiles pre-existed
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Add account_status check constraint if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_profiles_account_status'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT chk_profiles_account_status
      CHECK (account_status IN ('active', 'inactive', 'suspended'));
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_email_lower
  ON public.profiles (LOWER(email));

CREATE INDEX IF NOT EXISTS idx_profiles_business_id
  ON public.profiles (business_id);

CREATE INDEX IF NOT EXISTS idx_profiles_role_id
  ON public.profiles (role_id);

CREATE INDEX IF NOT EXISTS idx_profiles_account_status
  ON public.profiles (account_status);

COMMENT ON TABLE public.profiles IS 'User & staff profiles whose id strictly matches auth.users.id.';
