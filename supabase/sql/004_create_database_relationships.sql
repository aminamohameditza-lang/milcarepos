-- =============================================================================
-- 004_create_database_relationships.sql
-- Purpose: Attach role_id FK on profiles and enforce business_id relationships
--          across operational tables without breaking existing data.
-- =============================================================================

-- 1. Link profiles.role_id -> roles.id when types match (UUID -> UUID)
DO $$
DECLARE
  profile_role_type TEXT;
  roles_id_type TEXT;
BEGIN
  SELECT data_type INTO profile_role_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'role_id';

  SELECT data_type INTO roles_id_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'roles' AND column_name = 'id';

  IF profile_role_type = roles_id_type AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_profiles_role_id'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT fk_profiles_role_id
      FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE SET NULL;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Link profiles.business_id -> businesses.id when types match
DO $$
DECLARE
  profile_biz_type TEXT;
  biz_id_type TEXT;
BEGIN
  SELECT data_type INTO profile_biz_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'business_id';

  SELECT data_type INTO biz_id_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'businesses' AND column_name = 'id';

  IF profile_biz_type = biz_id_type AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_profiles_business_id'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT fk_profiles_business_id
      FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE RESTRICT;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3. Ensure operational business tables carry indexed business_id columns
DO $$
DECLARE
  tbl TEXT;
  tables_to_check TEXT[] := ARRAY[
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
  FOREACH tbl IN ARRAY tables_to_check LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS business_id TEXT;', tbl);
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'tenant_id'
      ) THEN
        EXECUTE format('UPDATE public.%I SET business_id = tenant_id WHERE business_id IS NULL;', tbl);
      END IF;
      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (business_id);', 'idx_' || tbl || '_business_id', tbl);
    END IF;
  END LOOP;
END $$;

-- 4. Refresh standardized sales and inventory views if underlying tables exist
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'orders') THEN
    EXECUTE $view$
      CREATE OR REPLACE VIEW public.sales AS
      SELECT
        id,
        COALESCE(business_id, tenant_id) AS business_id,
        branch_id,
        customer_id,
        customer_name,
        items,
        subtotal,
        tax,
        discount,
        total,
        payment_method,
        payment_status,
        cashier_name,
        created_at
      FROM public.orders;
    $view$;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'products') THEN
    EXECUTE $view$
      CREATE OR REPLACE VIEW public.inventory AS
      SELECT
        id,
        COALESCE(business_id, tenant_id) AS business_id,
        branch_id,
        name,
        sku,
        category,
        description,
        supplier,
        price,
        cost_price,
        stock,
        min_stock_alert,
        unit,
        barcode,
        barcode_format,
        qr_code_id,
        photos,
        image_url,
        updated_at
      FROM public.products;
    $view$;
  END IF;
END $$;
