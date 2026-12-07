-- =============================================================================
-- 007_create_rls_policies.sql
-- Purpose: Enforce strict business_id isolation and role-based access control
--          using auth.uid() and database-verified membership/roles.
-- =============================================================================

-- 1. Table: businesses
DROP POLICY IF EXISTS "businesses_auth_access" ON public.businesses;
DROP POLICY IF EXISTS "businesses_select" ON public.businesses;
DROP POLICY IF EXISTS "businesses_insert" ON public.businesses;
DROP POLICY IF EXISTS "businesses_update" ON public.businesses;
DROP POLICY IF EXISTS "businesses_delete" ON public.businesses;

CREATE POLICY "businesses_select" ON public.businesses
  FOR SELECT TO authenticated
  USING (public.user_can_access_business(id::text));

CREATE POLICY "businesses_insert" ON public.businesses
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "businesses_update" ON public.businesses
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.is_business_super_admin(id::text))
  WITH CHECK (owner_id = auth.uid() OR public.is_business_super_admin(id::text));

CREATE POLICY "businesses_delete" ON public.businesses
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

-- 2. Table: profiles
DROP POLICY IF EXISTS "profiles_tenant_access" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete" ON public.profiles;

CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.user_can_access_business(business_id::text)
  );

CREATE POLICY "profiles_insert" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_business_super_admin(business_id::text)
    OR (
      id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.businesses b
        WHERE b.id::text = business_id::text
          AND b.owner_id = auth.uid()
      )
    )
  );

CREATE POLICY "profiles_update" ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    id = auth.uid()
    OR public.is_business_super_admin(business_id::text)
  )
  WITH CHECK (
    public.is_business_super_admin(business_id::text)
    OR (
      id = auth.uid()
      AND business_id::text = public.get_auth_business_id()
    )
  );

CREATE POLICY "profiles_delete" ON public.profiles
  FOR DELETE TO authenticated
  USING (
    id <> auth.uid()
    AND public.is_business_super_admin(business_id::text)
  );

-- 3. Table: roles
DROP POLICY IF EXISTS "roles_tenant_access" ON public.roles;
DROP POLICY IF EXISTS "roles_select" ON public.roles;
DROP POLICY IF EXISTS "roles_insert" ON public.roles;
DROP POLICY IF EXISTS "roles_update" ON public.roles;
DROP POLICY IF EXISTS "roles_delete" ON public.roles;
DROP POLICY IF EXISTS "roles_all" ON public.roles;

CREATE POLICY "roles_select" ON public.roles
  FOR SELECT TO authenticated
  USING (business_id IS NULL OR public.user_can_access_business(business_id::text));

CREATE POLICY "roles_insert" ON public.roles
  FOR INSERT TO authenticated
  WITH CHECK (
    business_id IS NOT NULL
    AND public.is_business_super_admin(business_id::text)
  );

CREATE POLICY "roles_update" ON public.roles
  FOR UPDATE TO authenticated
  USING (
    business_id IS NOT NULL
    AND public.is_business_super_admin(business_id::text)
  )
  WITH CHECK (
    business_id IS NOT NULL
    AND public.is_business_super_admin(business_id::text)
  );

CREATE POLICY "roles_delete" ON public.roles
  FOR DELETE TO authenticated
  USING (
    business_id IS NOT NULL
    AND public.is_business_super_admin(business_id::text)
  );

-- 4. Table: permissions & role_permissions
DROP POLICY IF EXISTS "permissions_public_read" ON public.permissions;
CREATE POLICY "permissions_public_read" ON public.permissions
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "role_permissions_read" ON public.role_permissions;
DROP POLICY IF EXISTS "role_permissions_manage" ON public.role_permissions;
DROP POLICY IF EXISTS "role_permissions_insert" ON public.role_permissions;
DROP POLICY IF EXISTS "role_permissions_update" ON public.role_permissions;
DROP POLICY IF EXISTS "role_permissions_delete" ON public.role_permissions;

CREATE POLICY "role_permissions_read" ON public.role_permissions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.roles r
      WHERE r.id = role_id
        AND (r.business_id IS NULL OR public.user_can_access_business(r.business_id::text))
    )
  );

CREATE POLICY "role_permissions_insert" ON public.role_permissions
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.roles r
      WHERE r.id = role_id
        AND r.business_id IS NOT NULL
        AND public.is_business_super_admin(r.business_id::text)
    )
  );

CREATE POLICY "role_permissions_update" ON public.role_permissions
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.roles r
      WHERE r.id = role_id
        AND r.business_id IS NOT NULL
        AND public.is_business_super_admin(r.business_id::text)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.roles r
      WHERE r.id = role_id
        AND r.business_id IS NOT NULL
        AND public.is_business_super_admin(r.business_id::text)
    )
  );

CREATE POLICY "role_permissions_delete" ON public.role_permissions
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.roles r
      WHERE r.id = role_id
        AND r.business_id IS NOT NULL
        AND public.is_business_super_admin(r.business_id::text)
    )
  );

-- 5. Table: user_permissions
DROP POLICY IF EXISTS "user_permissions_access" ON public.user_permissions;
DROP POLICY IF EXISTS "user_permissions_select" ON public.user_permissions;
DROP POLICY IF EXISTS "user_permissions_manage" ON public.user_permissions;
DROP POLICY IF EXISTS "user_permissions_insert" ON public.user_permissions;
DROP POLICY IF EXISTS "user_permissions_update" ON public.user_permissions;
DROP POLICY IF EXISTS "user_permissions_delete" ON public.user_permissions;

CREATE POLICY "user_permissions_select" ON public.user_permissions
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id
        AND public.is_business_super_admin(p.business_id::text)
    )
  );

CREATE POLICY "user_permissions_insert" ON public.user_permissions
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id
        AND public.is_business_super_admin(p.business_id::text)
    )
  );

CREATE POLICY "user_permissions_update" ON public.user_permissions
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id
        AND public.is_business_super_admin(p.business_id::text)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id
        AND public.is_business_super_admin(p.business_id::text)
    )
  );

CREATE POLICY "user_permissions_delete" ON public.user_permissions
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id
        AND public.is_business_super_admin(p.business_id::text)
    )
  );

-- 6. Operational Multi-Tenant Business Tables (Strict business_id Isolation)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'tenants') THEN
    EXECUTE 'DROP POLICY IF EXISTS "tenants_auth_access" ON public.tenants';
    EXECUTE 'DROP POLICY IF EXISTS "tenants_select" ON public.tenants';
    EXECUTE 'DROP POLICY IF EXISTS "tenants_insert" ON public.tenants';
    EXECUTE 'DROP POLICY IF EXISTS "tenants_update" ON public.tenants';
    EXECUTE 'DROP POLICY IF EXISTS "tenants_delete" ON public.tenants';

    EXECUTE 'CREATE POLICY "tenants_select" ON public.tenants FOR SELECT TO authenticated USING (public.user_can_access_business(id))';
    EXECUTE 'CREATE POLICY "tenants_insert" ON public.tenants FOR INSERT TO authenticated WITH CHECK (owner_user_id = auth.uid())';
    EXECUTE 'CREATE POLICY "tenants_update" ON public.tenants FOR UPDATE TO authenticated USING (owner_user_id = auth.uid() OR public.is_business_super_admin(id)) WITH CHECK (owner_user_id = auth.uid() OR public.is_business_super_admin(id))';
    EXECUTE 'CREATE POLICY "tenants_delete" ON public.tenants FOR DELETE TO authenticated USING (owner_user_id = auth.uid())';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'branches') THEN
    EXECUTE 'DROP POLICY IF EXISTS "branches_tenant_access" ON public.branches';
    EXECUTE 'CREATE POLICY "branches_tenant_access" ON public.branches FOR ALL TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id))) WITH CHECK (public.is_business_super_admin(COALESCE(business_id, tenant_id)))';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'tenant_users') THEN
    EXECUTE 'DROP POLICY IF EXISTS "tenant_users_access" ON public.tenant_users';
    EXECUTE 'CREATE POLICY "tenant_users_access" ON public.tenant_users FOR ALL TO authenticated USING (public.user_can_access_business(tenant_id)) WITH CHECK (public.is_business_super_admin(tenant_id))';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'products') THEN
    EXECUTE 'DROP POLICY IF EXISTS "products_tenant_access" ON public.products';
    EXECUTE 'DROP POLICY IF EXISTS "products_select" ON public.products';
    EXECUTE 'DROP POLICY IF EXISTS "products_insert" ON public.products';
    EXECUTE 'DROP POLICY IF EXISTS "products_update" ON public.products';
    EXECUTE 'DROP POLICY IF EXISTS "products_delete" ON public.products';
    EXECUTE 'CREATE POLICY "products_select" ON public.products FOR SELECT TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
    EXECUTE 'CREATE POLICY "products_insert" ON public.products FOR INSERT TO authenticated WITH CHECK (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
    EXECUTE 'CREATE POLICY "products_update" ON public.products FOR UPDATE TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id))) WITH CHECK (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
    EXECUTE 'CREATE POLICY "products_delete" ON public.products FOR DELETE TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'orders') THEN
    EXECUTE 'DROP POLICY IF EXISTS "orders_tenant_access" ON public.orders';
    EXECUTE 'DROP POLICY IF EXISTS "orders_select" ON public.orders';
    EXECUTE 'DROP POLICY IF EXISTS "orders_insert" ON public.orders';
    EXECUTE 'DROP POLICY IF EXISTS "orders_update" ON public.orders';
    EXECUTE 'DROP POLICY IF EXISTS "orders_delete" ON public.orders';
    EXECUTE 'CREATE POLICY "orders_select" ON public.orders FOR SELECT TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
    EXECUTE 'CREATE POLICY "orders_insert" ON public.orders FOR INSERT TO authenticated WITH CHECK (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
    EXECUTE 'CREATE POLICY "orders_update" ON public.orders FOR UPDATE TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id))) WITH CHECK (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
    EXECUTE 'CREATE POLICY "orders_delete" ON public.orders FOR DELETE TO authenticated USING (public.is_business_super_admin(COALESCE(business_id, tenant_id)))';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'customers') THEN
    EXECUTE 'DROP POLICY IF EXISTS "customers_tenant_access" ON public.customers';
    EXECUTE 'CREATE POLICY "customers_tenant_access" ON public.customers FOR ALL TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id))) WITH CHECK (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'employees') THEN
    EXECUTE 'DROP POLICY IF EXISTS "employees_tenant_access" ON public.employees';
    EXECUTE 'CREATE POLICY "employees_tenant_access" ON public.employees FOR ALL TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id))) WITH CHECK (public.is_business_super_admin(COALESCE(business_id, tenant_id)))';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'expenses') THEN
    EXECUTE 'DROP POLICY IF EXISTS "expenses_tenant_access" ON public.expenses';
    EXECUTE 'CREATE POLICY "expenses_tenant_access" ON public.expenses FOR ALL TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id))) WITH CHECK (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'discount_requests') THEN
    EXECUTE 'DROP POLICY IF EXISTS "discount_requests_tenant_access" ON public.discount_requests';
    EXECUTE 'CREATE POLICY "discount_requests_tenant_access" ON public.discount_requests FOR ALL TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id))) WITH CHECK (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'promo_codes') THEN
    EXECUTE 'DROP POLICY IF EXISTS "promo_codes_tenant_access" ON public.promo_codes';
    EXECUTE 'CREATE POLICY "promo_codes_tenant_access" ON public.promo_codes FOR ALL TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id))) WITH CHECK (public.user_can_access_business(COALESCE(business_id, tenant_id)))';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'discount_policies') THEN
    EXECUTE 'DROP POLICY IF EXISTS "discount_policies_tenant_access" ON public.discount_policies';
    EXECUTE 'CREATE POLICY "discount_policies_tenant_access" ON public.discount_policies FOR ALL TO authenticated USING (public.user_can_access_business(COALESCE(business_id, tenant_id))) WITH CHECK (public.is_business_super_admin(COALESCE(business_id, tenant_id)))';
  END IF;
END $$;
