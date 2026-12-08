import type { VercelRequest, VercelResponse } from '@vercel/node';
import { validateUpdateStaffPayload } from '../../src/utils/staffAuthBackend.ts';
import {
  createSupabaseAdminClient,
  extractBearerToken,
  authenticateSuperAdminCaller,
  resolveOrCreateRoleId,
  syncUserPermissions,
  isValidUuid,
  prepareStaffApiHeaders,
  sendMethodNotAllowed,
} from '../_lib/supabaseAdmin.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  prepareStaffApiHeaders(res, ['POST', 'PATCH', 'PUT']);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST' && req.method !== 'PATCH' && req.method !== 'PUT') {
    return sendMethodNotAllowed(req, res, ['POST', 'PATCH', 'PUT']);
  }

  const adminRes = createSupabaseAdminClient();
  if (!adminRes.ok) {
    return res.status(adminRes.status).json({ ok: false, error: adminRes.error });
  }
  const supabaseAdmin = adminRes.client;

  try {
    const jwt = extractBearerToken(req.headers);
    const callerAuth = await authenticateSuperAdminCaller(supabaseAdmin, jwt);
    if (!callerAuth.ok) {
      return res.status(callerAuth.status).json({
        ok: false,
        ...(callerAuth.code ? { code: callerAuth.code } : {}),
        error: callerAuth.error,
      });
    }

    const validation = validateUpdateStaffPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({ ok: false, error: validation.error });
    }
    const update = validation.data;

    if (!isValidUuid(update.userId)) {
      return res.status(400).json({ ok: false, error: 'A valid staff UUID is required.' });
    }

    // Verify target profile exists and belongs to caller's verified business_id
    const { data: targetProfile, error: fetchErr } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email, phone, business_id, role_id, account_status')
      .eq('id', update.userId)
      .maybeSingle();

    if (fetchErr || !targetProfile) {
      return res.status(404).json({ ok: false, error: 'Staff profile not found.' });
    }

    if (String(targetProfile.business_id) !== String(callerAuth.businessId)) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: Cannot modify staff belonging to another business.',
      });
    }

    if (
      update.userId === callerAuth.callerUserId &&
      ((update.canonicalRole && update.canonicalRole !== 'super_admin') ||
        (update.accountStatus && update.accountStatus !== 'active'))
    ) {
      return res.status(400).json({
        ok: false,
        error: 'Cannot demote or deactivate your own Super Administrator account.',
      });
    }

    // Protect business owner from demotion or deactivation
    if (
      (update.canonicalRole && update.canonicalRole !== 'super_admin') ||
      (update.accountStatus && update.accountStatus !== 'active')
    ) {
      const { data: ownedBiz } = await supabaseAdmin
        .from('businesses')
        .select('id')
        .eq('id', callerAuth.businessId)
        .eq('owner_id', update.userId)
        .maybeSingle();

      if (ownedBiz) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: The business owner account cannot be demoted or deactivated.',
        });
      }
    }

    const profileUpdates: Record<string, unknown> = {};
    if (update.fullName !== undefined) profileUpdates.full_name = update.fullName;
    if (update.phone !== undefined) profileUpdates.phone = update.phone;
    if (update.accountStatus !== undefined) profileUpdates.account_status = update.accountStatus;

    let resolvedRoleId: string | null | undefined = targetProfile.role_id
      ? String(targetProfile.role_id)
      : undefined;
    if (update.canonicalRole) {
      resolvedRoleId = await resolveOrCreateRoleId(
        supabaseAdmin,
        update.canonicalRole,
        callerAuth.businessId
      );
      profileUpdates.role_id = resolvedRoleId;
    }

    if (Object.keys(profileUpdates).length > 0) {
      const { error: updateErr } = await supabaseAdmin
        .from('profiles')
        .update(profileUpdates)
        .eq('id', update.userId);

      if (updateErr) {
        return res.status(500).json({
          ok: false,
          error: `Failed to update staff profile: ${updateErr.message}`,
        });
      }
    }

    // Mirror metadata & active/banned state in Supabase Auth
    const authAttrs: {
      user_metadata?: Record<string, unknown>;
      app_metadata?: Record<string, unknown>;
      ban_duration?: string;
    } = {};

    if (update.fullName !== undefined || update.canonicalRole !== undefined) {
      authAttrs.user_metadata = {
        ...(update.fullName !== undefined ? { full_name: update.fullName } : {}),
        ...(update.canonicalRole !== undefined ? { role: update.canonicalRole } : {}),
      };
    }
    if (update.canonicalRole !== undefined) {
      authAttrs.app_metadata = {
        role: update.canonicalRole,
        business_id: callerAuth.businessId,
      };
    }
    if (update.accountStatus !== undefined) {
      authAttrs.ban_duration = update.accountStatus === 'active' ? 'none' : '876000h';
    }

    if (Object.keys(authAttrs).length > 0) {
      const { error: authUpdateErr } = await supabaseAdmin.auth.admin.updateUserById(
        update.userId,
        authAttrs
      );
      if (authUpdateErr) {
        return res.status(500).json({
          ok: false,
          error: `Profile updated, but Supabase Auth update failed: ${authUpdateErr.message}`,
        });
      }
    }

    if (update.permissions !== undefined) {
      await syncUserPermissions(
        supabaseAdmin,
        update.userId,
        callerAuth.callerUserId,
        update.permissions
      );
    }

    // Best-effort sync to employees & tenant_users
    try {
      const empUpdates: Record<string, unknown> = {
        assigned_by: update.assignedBy,
        duties_updated_at: new Date().toISOString(),
      };
      if (update.fullName !== undefined) empUpdates.name = update.fullName;
      if (update.phone !== undefined) empUpdates.phone = update.phone;
      if (update.displayRole !== undefined) empUpdates.position = update.displayRole;
      if (update.branchId !== undefined) empUpdates.branch_id = update.branchId;
      if (update.salary !== undefined) empUpdates.salary = update.salary;
      if (update.accountStatus !== undefined) empUpdates.status = update.accountStatus;
      if (update.permissions !== undefined) empUpdates.duties = update.permissions;
      if (update.customDuties !== undefined) empUpdates.custom_duties = update.customDuties;

      await supabaseAdmin.from('employees').update(empUpdates).eq('id', update.userId);

      const tenantUserUpdates: Record<string, unknown> = {};
      if (update.fullName !== undefined) tenantUserUpdates.name = update.fullName;
      if (update.displayRole !== undefined) tenantUserUpdates.role = update.displayRole;
      if (update.branchId !== undefined) tenantUserUpdates.branch_id = update.branchId;
      if (Object.keys(tenantUserUpdates).length > 0) {
        await supabaseAdmin
          .from('tenant_users')
          .update(tenantUserUpdates)
          .eq('auth_user_id', update.userId);
      }
    } catch {
      // ignore optional sync error
    }

    return res.status(200).json({
      ok: true,
      userId: update.userId,
      businessId: callerAuth.businessId,
      roleId: resolvedRoleId,
      role: update.displayRole,
      canonicalRole: update.canonicalRole,
      accountStatus: update.accountStatus ?? targetProfile.account_status,
      message: `Updated staff account ${targetProfile.email}.`,
    });
  } catch (err) {
    console.error('POST /api/staff/update error:', err);
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Internal server error.',
    });
  }
}
