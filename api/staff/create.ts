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
      return res.status(callerAuth.status).json({ ok: false, error: callerAuth.error });
    }

    // 2. Validate staff payload
    const validation = validateCreateStaffPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({ ok: false, error: validation.error });
    }
    const staff = validation.data;
    const businessId = callerAuth.businessId;

    // 3. Create REAL Supabase Auth user (must succeed before any profile insert)
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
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

    if (authError || !authData?.user) {
      const msg = authError?.message || 'Failed to create user in Supabase Authentication.';
      const isDuplicate =
        msg.toLowerCase().includes('already') &&
        (msg.toLowerCase().includes('registered') || msg.toLowerCase().includes('exists'));
      return res.status(isDuplicate ? 409 : 400).json({
        ok: false,
        error: msg,
      });
    }

    const newAuthUserId = authData.user.id;

    // 4. Resolve role_id in public.roles, insert staff profile, and assign permissions (atomic rollback on failure)
    let roleId: string;
    try {
      roleId = await resolveOrCreateRoleId(supabaseAdmin, staff.canonicalRole, businessId);

      const { error: profileError } = await supabaseAdmin.from('profiles').insert({
        id: newAuthUserId,
        full_name: staff.fullName,
        email: staff.email,
        phone: staff.phone,
        business_id: businessId,
        role_id: roleId,
        account_status: staff.accountStatus,
      });

      if (profileError) {
        throw new Error(profileError.message);
      }

      // 5. If status was explicitly inactive/suspended at creation, mirror ban in Auth
      if (staff.accountStatus !== 'active') {
        const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(newAuthUserId, {
          ban_duration: '876000h',
        });
        if (banErr) {
          throw new Error(banErr.message);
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
      await supabaseAdmin.auth.admin.deleteUser(newAuthUserId).catch(() => undefined);
      const detail = setupErr instanceof Error ? setupErr.message : 'Unknown setup error';
      return res.status(500).json({
        ok: false,
        error: `Staff profile setup failed (${detail}). Supabase Auth user creation was rolled back.`,
      });
    }

    // 8. Sync legacy operational tables if applicable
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
      roleId,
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
        role_id: roleId,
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
