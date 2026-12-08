import type { VercelRequest, VercelResponse } from '@vercel/node';
import { validateCreateStaffPayload } from '../../src/utils/staffAuthBackend.ts';
import {
  createSupabaseAdminClient,
  extractBearerToken,
  authenticateSuperAdminCaller,
  resolveOrCreateRoleId,
  syncUserPermissions,
  syncLegacyStaffTables,
  prepareStaffApiHeaders,
  sendMethodNotAllowed,
  isValidUuid,
} from '../_lib/supabaseAdmin.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  prepareStaffApiHeaders(res, ['POST']);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return sendMethodNotAllowed(req, res, ['POST']);
  }

  const adminRes = createSupabaseAdminClient();
  if (!adminRes.ok) {
    return res.status(adminRes.status).json({ ok: false, error: adminRes.error });
  }
  const supabaseAdmin = adminRes.client;

  try {
    // 1. Verify authenticated Super Administrator JWT and database profile/business ownership
    const jwt = extractBearerToken(req.headers);
    const callerAuth = await authenticateSuperAdminCaller(supabaseAdmin, jwt);
    if (!callerAuth.ok) {
      return res.status(callerAuth.status).json({
        ok: false,
        ...(callerAuth.code ? { code: callerAuth.code } : {}),
        error: callerAuth.error,
      });
    }

    // 2. Validate staff payload
    let rawBody = req.body;
    if (typeof rawBody === 'string') {
      try {
        rawBody = JSON.parse(rawBody);
      } catch {
        rawBody = {};
      }
    }

    const validation = validateCreateStaffPayload(rawBody);
    if (!validation.valid) {
      return res.status(400).json({ ok: false, error: validation.error });
    }
    const staff = validation.data;
    const businessId = callerAuth.businessId;

    // 3. Create REAL Supabase Auth user (must succeed before any profile insert)
    let authData: { user?: { id: string } | null } | null = null;
    let authError: { message?: string; status?: number; code?: string; name?: string } | null = null;

    try {
      const authRes = await supabaseAdmin.auth.admin.createUser({
        email: staff.email,
        password: staff.password,
        email_confirm: true,
        user_metadata: {
          full_name: staff.fullName,
          role: staff.canonicalRole,
        },
        app_metadata: {
          role: staff.canonicalRole,
          business_id: businessId,
        },
      });
      authData = authRes.data as { user?: { id: string } | null };
      authError = authRes.error;
    } catch (createEx) {
      console.error('[API /api/staff/create] Exception during supabaseAdmin.auth.admin.createUser:', createEx);
      return res.status(500).json({
        ok: false,
        error: `Supabase Auth Admin call failed: ${createEx instanceof Error ? createEx.message : 'Network or transport error'}`,
        hint: 'Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or check /api/staff/debug.',
      });
    }

    if (authError || !authData?.user) {
      console.error('[API /api/staff/create] Auth error from Supabase:', {
        status: authError?.status,
        name: authError?.name,
        message: authError?.message,
      });

      const msg = authError?.message || 'Failed to create user in Supabase Authentication.';
      const isDuplicate =
        msg.toLowerCase().includes('already') &&
        (msg.toLowerCase().includes('registered') || msg.toLowerCase().includes('exists'));

      const status = isDuplicate ? 409 : (authError?.status && authError.status >= 400 && authError.status < 600 ? authError.status : 400);

      return res.status(status).json({
        ok: false,
        error: isDuplicate
          ? `A user with email '${staff.email}' is already registered in Supabase Authentication.`
          : msg,
        details: {
          code: authError?.code || (isDuplicate ? 'user_already_exists' : 'auth_error'),
          status,
        },
      });
    }

    const newAuthUserId = authData.user.id;

    // 4. Resolve role_id in public.roles, insert staff profile, and assign permissions (atomic rollback on failure)
    let roleId: string | null = null;
    try {
      roleId = await resolveOrCreateRoleId(supabaseAdmin, staff.canonicalRole, businessId);

      // Use upsert to prevent duplicate key violations if a trigger on auth.users already created a profile stub
      const { error: profileError } = await supabaseAdmin.from('profiles').upsert(
        {
          id: newAuthUserId,
          full_name: staff.fullName,
          email: staff.email,
          phone: staff.phone,
          business_id: businessId,
          role_id: isValidUuid(roleId) ? roleId : null,
          account_status: staff.accountStatus,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (profileError) {
        throw new Error(profileError.message);
      }

      // 5. If status was explicitly inactive/suspended at creation, mirror ban in Auth
      if (staff.accountStatus !== 'active') {
        const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(newAuthUserId, {
          ban_duration: '87600h',
        });
        if (banErr) {
          console.warn('[API /api/staff/create] Notice: failed to set auth ban_duration:', banErr.message);
        }
      }

      // 6. Assign permissions in user_permissions
      await syncUserPermissions(
        supabaseAdmin,
        newAuthUserId,
        callerAuth.callerUserId,
        staff.permissions
      );
    } catch (setupErr) {
      console.error('[API /api/staff/create] Setup error after Auth user created:', setupErr);
      await supabaseAdmin.auth.admin.deleteUser(newAuthUserId).catch(() => undefined);
      const detail = setupErr instanceof Error ? setupErr.message : 'Unknown setup error';
      return res.status(500).json({
        ok: false,
        error: `Staff profile setup failed (${detail}). Supabase Auth user creation was rolled back.`,
      });
    }

    // 7. Sync legacy operational tables if applicable
    await syncLegacyStaffTables(supabaseAdmin, {
      userId: newAuthUserId,
      businessId,
      branchId: staff.branchId,
      fullName: staff.fullName,
      email: staff.email,
      phone: staff.phone,
      displayRole: staff.displayRole,
      salary: staff.salary,
      accountStatus: staff.accountStatus,
      permissions: staff.permissions,
      customDuties: staff.customDuties,
      assignedBy: staff.assignedBy,
    });

    return res.status(201).json({
      ok: true,
      userId: newAuthUserId,
      businessId,
      roleId: roleId || undefined,
      role: staff.displayRole,
      canonicalRole: staff.canonicalRole,
      permissions: staff.permissions,
      accountStatus: staff.accountStatus,
      user: {
        id: newAuthUserId,
        email: staff.email,
        full_name: staff.fullName,
        role: staff.displayRole,
        canonical_role: staff.canonicalRole,
        role_id: roleId || undefined,
        business_id: businessId,
        account_status: staff.accountStatus,
      },
      message: `Staff user ${staff.email} created in Supabase Auth (UUID: ${newAuthUserId}) and linked to business ${businessId}.`,
    });
  } catch (err) {
    console.error('POST /api/staff/create error:', err);
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Internal server error.',
    });
  }
}
