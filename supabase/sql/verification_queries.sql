-- =============================================================================
-- verification_queries.sql
-- Purpose: Diagnostic & verification SQL queries for Supabase SQL Editor
-- =============================================================================

-- 1. Check whether profiles are 1:1 linked to real auth.users UUIDs
SELECT
  p.id AS profile_id,
  u.id AS auth_user_id,
  p.full_name,
  p.email AS profile_email,
  u.email AS auth_email,
  p.business_id,
  r.role_name,
  p.account_status,
  (p.id = u.id) AS uuid_matches
FROM public.profiles p
LEFT JOIN auth.users u ON u.id = p.id
LEFT JOIN public.roles r ON r.id = p.role_id
ORDER BY p.created_at DESC;

-- 2. Verify all staff profiles have valid Auth UUIDs & active auth.users records
SELECT
  COUNT(*) AS total_profiles,
  COUNT(u.id) AS linked_to_auth_users,
  COUNT(*) FILTER (WHERE u.id IS NULL) AS missing_auth_users,
  COUNT(*) FILTER (WHERE p.business_id IS NULL) AS missing_business_id
FROM public.profiles p
LEFT JOIN auth.users u ON u.id = p.id;

-- 3. Verify every staff member is linked to an existing business
SELECT
  p.id,
  p.full_name,
  p.email,
  p.business_id,
  b.business_name,
  b.owner_id,
  p.account_status
FROM public.profiles p
LEFT JOIN public.businesses b ON b.id = p.business_id
WHERE b.id IS NULL OR p.business_id IS NULL;

-- 4. Verify staff role & permission assignments (both role_permissions & user_permissions)
SELECT
  p.id AS user_id,
  p.full_name,
  p.email,
  b.business_name,
  r.role_name,
  COALESCE(
    ARRAY_AGG(DISTINCT perm_user.permission_name) FILTER (WHERE perm_user.permission_name IS NOT NULL),
    ARRAY[]::TEXT[]
  ) AS direct_user_permissions,
  COALESCE(
    ARRAY_AGG(DISTINCT perm_role.permission_name) FILTER (WHERE perm_role.permission_name IS NOT NULL),
    ARRAY[]::TEXT[]
  ) AS role_default_permissions
FROM public.profiles p
LEFT JOIN public.businesses b ON b.id = p.business_id
LEFT JOIN public.roles r ON r.id = p.role_id
LEFT JOIN public.user_permissions up ON up.user_id = p.id
LEFT JOIN public.permissions perm_user ON perm_user.id = up.permission_id
LEFT JOIN public.role_permissions rp ON rp.role_id = p.role_id
LEFT JOIN public.permissions perm_role ON perm_role.id = rp.permission_id
GROUP BY p.id, p.full_name, p.email, b.business_name, r.role_name
ORDER BY b.business_name NULLS LAST, p.full_name;

-- 5. Detect orphaned profiles or auth.users without profiles
SELECT
  'profile_without_auth_user' AS issue_type,
  p.id AS user_id,
  p.email
FROM public.profiles p
LEFT JOIN auth.users u ON u.id = p.id
WHERE u.id IS NULL
UNION ALL
SELECT
  'auth_user_without_profile' AS issue_type,
  u.id AS user_id,
  u.email
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL;

-- 6. Confirm Row Level Security (RLS) is enabled across all core tables
SELECT
  schemaname,
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'businesses',
    'profiles',
    'roles',
    'permissions',
    'role_permissions',
    'user_permissions',
    'tenants',
    'branches',
    'products',
    'orders',
    'customers',
    'employees',
    'expenses'
  )
ORDER BY tablename;
