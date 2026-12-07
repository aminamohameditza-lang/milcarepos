-- =============================================================================
-- 001_create_businesses.sql
-- Purpose: Create the businesses table with strict owner_id references and indexes
-- Safe to run in Supabase Dashboard -> SQL Editor (Idempotent & Non-Destructive)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name TEXT NOT NULL,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure expected columns exist if table pre-existed from an earlier schema
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS business_name TEXT,
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_businesses_owner_id
  ON public.businesses (owner_id);

CREATE INDEX IF NOT EXISTS idx_businesses_name
  ON public.businesses (LOWER(business_name));

COMMENT ON TABLE public.businesses IS 'Organizations/businesses owned by Super Administrators in Supabase Auth.';
