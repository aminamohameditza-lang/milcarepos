-- =============================================================================
-- 003_create_roles_permissions.sql
-- Purpose: Create roles, permissions, role_permissions, and user_permissions
-- Safe to run in Supabase Dashboard -> SQL Editor (Idempotent & Non-Destructive)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_name TEXT NOT NULL,
  description TEXT DEFAULT '',
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.roles
  ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_global_name
  ON public.roles (LOWER(role_name))
  WHERE business_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_business_name
  ON public.roles (business_id, LOWER(role_name))
  WHERE business_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_roles_business_id
  ON public.roles (business_id);

CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  permission_name TEXT UNIQUE NOT NULL,
  description TEXT DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_permissions_name_lower
  ON public.permissions (LOWER(permission_name));

CREATE TABLE IF NOT EXISTS public.role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  CONSTRAINT uq_role_permissions_pair UNIQUE (role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id
  ON public.role_permissions (role_id);

CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id
  ON public.role_permissions (permission_id);

CREATE TABLE IF NOT EXISTS public.user_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_permissions_pair UNIQUE (user_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_user_permissions_user_id
  ON public.user_permissions (user_id);

CREATE INDEX IF NOT EXISTS idx_user_permissions_permission_id
  ON public.user_permissions (permission_id);
