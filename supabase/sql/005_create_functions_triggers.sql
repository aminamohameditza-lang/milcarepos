-- =============================================================================
-- 005_create_functions_triggers.sql
-- Purpose: Safe PostgreSQL functions & triggers for:
--   1. Automatic updated_at maintenance
--   2. RLS helper verification (non-recursive, search_path hardened)
--   3. Preventing unauthorized role escalation & business_id tampering
--   4. Protecting business ownership integrity
--   5. Keeping profile email synchronized with auth.users updates (never faking Auth)
-- =============================================================================

-- 1. Automatic updated_at maintenance
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_set_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Trusted Database-Backed Auth Helpers (used inside RLS policies)
--    Always read role and business_id from database tables, never frontend input.

CREATE OR REPLACE FUNCTION public.get_auth_business_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT p.business_id::text
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.account_status = 'active'
      LIMIT 1
    ),
    (
      SELECT b.id::text
      FROM public.businesses b
      WHERE b.owner_id = auth.uid()
      LIMIT 1
    )
  );
$$;

REVOKE ALL ON FUNCTION public.get_auth_business_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_auth_business_id() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.user_can_access_business(target_business_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    target_business_id IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM public.businesses b
        WHERE b.id::text = target_business_id
          AND b.owner_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.business_id::text = target_business_id
          AND p.account_status = 'active'
      )
    )
  );
$$;

REVOKE ALL ON FUNCTION public.user_can_access_business(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.user_can_access_business(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_business_super_admin(target_business_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    target_business_id IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM public.businesses b
        WHERE b.id::text = target_business_id
          AND b.owner_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        LEFT JOIN public.roles r ON r.id::text = p.role_id::text
        WHERE p.id = auth.uid()
          AND p.business_id::text = target_business_id
          AND p.account_status = 'active'
          AND (
            LOWER(COALESCE(r.role_name, '')) IN ('super_admin', 'super administrator', 'owner')
            OR LOWER(COALESCE(p.role_id::text, '')) IN ('super_admin', 'super administrator', 'owner')
          )
      )
    )
  );
$$;

REVOKE ALL ON FUNCTION public.is_business_super_admin(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_business_super_admin(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.user_can_access_tenant(target_tenant_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.user_can_access_business(target_tenant_id);
$$;

REVOKE ALL ON FUNCTION public.user_can_access_tenant(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.user_can_access_tenant(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.user_has_permission(required_permission TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.account_status = 'active'
        AND public.is_business_super_admin(p.business_id::text)
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN public.user_permissions up ON up.user_id = p.id
      JOIN public.permissions perm ON perm.id = up.permission_id
      WHERE p.id = auth.uid()
        AND p.account_status = 'active'
        AND LOWER(perm.permission_name) = LOWER(required_permission)
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN public.role_permissions rp ON rp.role_id::text = p.role_id::text
      JOIN public.permissions perm ON perm.id = rp.permission_id
      WHERE p.id = auth.uid()
        AND p.account_status = 'active'
        AND LOWER(perm.permission_name) = LOWER(required_permission)
    )
  );
$$;

REVOKE ALL ON FUNCTION public.user_has_permission(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.user_has_permission(TEXT) TO authenticated, service_role;

-- 3. Prevent Unauthorized Role Escalation & business_id Tampering on Profiles
CREATE OR REPLACE FUNCTION public.prevent_unauthorized_profile_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  jwt_role TEXT := COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    ''
  );
  caller_uid UUID := auth.uid();
  is_super BOOLEAN;
BEGIN
  -- Allow privileged server-side service_role or direct SQL Editor administration
  IF jwt_role = 'service_role' OR caller_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- A regular authenticated user may only insert their OWN profile if they own the target business
    IF NEW.id <> caller_uid AND NOT public.is_business_super_admin(NEW.business_id::text) THEN
      RAISE EXCEPTION 'Unauthorized: only a Super Administrator can create staff profiles for this business.';
    END IF;

    IF NEW.id = caller_uid AND NOT public.is_business_super_admin(NEW.business_id::text) THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.businesses b
        WHERE b.id::text = NEW.business_id::text
          AND b.owner_id = caller_uid
      ) THEN
        RAISE EXCEPTION 'Unauthorized: cannot attach your profile to a business you do not own.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    is_super := public.is_business_super_admin(OLD.business_id::text);

    -- Staff cannot change their own (or anyone's) business_id, role_id, or account_status
    IF NOT is_super THEN
      IF NEW.business_id IS DISTINCT FROM OLD.business_id THEN
        RAISE EXCEPTION 'Forbidden: staff members cannot change their assigned business_id.';
      END IF;
      IF NEW.role_id IS DISTINCT FROM OLD.role_id THEN
        RAISE EXCEPTION 'Forbidden: staff members cannot change or escalate their own role.';
      END IF;
      IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
        RAISE EXCEPTION 'Forbidden: staff members cannot alter their own account_status.';
      END IF;
    ELSE
      -- Even a Super Admin of Business A cannot move a profile into Business B they do not own
      IF NEW.business_id IS DISTINCT FROM OLD.business_id
         AND NOT public.is_business_super_admin(NEW.business_id::text) THEN
        RAISE EXCEPTION 'Forbidden: cannot reassign profile to another business.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_escalation
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_unauthorized_profile_escalation();

-- 4. Maintain Business Ownership Integrity
CREATE OR REPLACE FUNCTION public.protect_business_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  jwt_role TEXT := COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    ''
  );
  caller_uid UUID := auth.uid();
BEGIN
  IF jwt_role = 'service_role' OR caller_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Prevent spoofing another user as owner_id during client signup
    IF NEW.owner_id IS NULL THEN
      NEW.owner_id := caller_uid;
    ELSIF NEW.owner_id <> caller_uid THEN
      RAISE EXCEPTION 'Forbidden: business ownership can only be assigned to the authenticated creator.';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id AND OLD.owner_id <> caller_uid THEN
      RAISE EXCEPTION 'Forbidden: only the current business owner can transfer business ownership.';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_businesses_protect_ownership ON public.businesses;
CREATE TRIGGER trg_businesses_protect_ownership
  BEFORE INSERT OR UPDATE ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_business_ownership();

-- 5. Safe Email Sync from auth.users -> Existing Profile Row Only
--    Does NOT create profiles or substitute for auth.admin.createUser().
CREATE OR REPLACE FUNCTION public.sync_profile_email_from_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND NEW.email IS NOT NULL THEN
    UPDATE public.profiles
    SET email = LOWER(NEW.email),
        updated_at = NOW()
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auth_user_email_sync ON auth.users;
CREATE TRIGGER trg_auth_user_email_sync
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_email_from_auth();
