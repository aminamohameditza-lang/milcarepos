-- =============================================================================
-- 006_enable_rls.sql
-- Purpose: Enable Row Level Security across all identity and business tables
-- Safe to execute repeatedly in Supabase Dashboard -> SQL Editor
-- =============================================================================

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;

-- Enable RLS on operational tables when present
DO $$
DECLARE
  tbl TEXT;
  operational_tables TEXT[] := ARRAY[
    'tenants',
    'branches',
    'tenant_users',
    'products',
    'orders',
    'customers',
    'employees',
    'expenses',
    'discount_requests',
    'promo_codes',
    'discount_policies'
  ];
BEGIN
  FOREACH tbl IN ARRAY operational_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    END IF;
  END LOOP;
END $$;
