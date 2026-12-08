import type { VercelRequest, VercelResponse } from '@vercel/node';
import { validateDeleteStaffPayload } from '../../src/utils/staffAuthBackend.ts';
import {
  createSupabaseAdminClient,
  extractBearerToken,
  authenticateSuperAdminCaller,
  isValidUuid,
  prepareStaffApiHeaders,
  sendMethodNotAllowed,
} from '../_lib/supabaseAdmin.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  prepareStaffApiHeaders(res, ['POST', 'DELETE']);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return sendMethodNotAllowed(req, res, ['POST', 'DELETE']);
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

    const bodySource =
      req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0
        ? req.body
        : req.query || {};
    const validation = validateDeleteStaffPayload(bodySource);
    if (!validation.valid) {
      return res.status(400).json({ ok: false, error: validation.error });
    }
    const { userId } = validation.data;

    if (!isValidUuid(userId)) {
      return res.status(400).json({ ok: false, error: 'A valid staff UUID is required.' });
    }

    if (userId === callerAuth.callerUserId) {
      return res.status(400).json({
        ok: false,
        error: 'You cannot delete your own Super Administrator account.',
      });
    }

    // Verify target profile exists and belongs to caller's verified business_id
    const { data: targetProfile, error: fetchErr } = await supabaseAdmin
      .from('profiles')
      .select('id, email, full_name, business_id')
      .eq('id', userId)
      .maybeSingle();

    if (fetchErr || !targetProfile) {
      return res.status(404).json({ ok: false, error: 'Staff profile not found.' });
    }

    if (String(targetProfile.business_id) !== String(callerAuth.businessId)) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: Cannot delete staff belonging to another business.',
      });
    }

    // Protect the business owner from deletion
    const { data: ownedBiz } = await supabaseAdmin
      .from('businesses')
      .select('id')
      .eq('id', callerAuth.businessId)
      .eq('owner_id', userId)
      .maybeSingle();

    if (ownedBiz) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: The business owner account cannot be deleted.',
      });
    }

    // Clear granted_by references so deleting auth.users never violates user_permissions FK
    try {
      await supabaseAdmin
        .from('user_permissions')
        .update({ granted_by: null })
        .eq('granted_by', userId);
    } catch {
      // non-fatal
    }

    // Delete from Supabase Auth (cascades to profiles & user_permissions)
    const { error: deleteAuthErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (deleteAuthErr) {
      return res.status(500).json({
        ok: false,
        error: `Failed to delete user from Supabase Authentication: ${deleteAuthErr.message}`,
      });
    }

    // Ensure profiles & legacy operational staff tables are also cleaned up
    try {
      await supabaseAdmin.from('profiles').delete().eq('id', userId);
    } catch {
      // ignore if already cascaded
    }
    try {
      await supabaseAdmin.from('employees').delete().eq('id', userId);
    } catch {
      // ignore optional sync error
    }
    try {
      await supabaseAdmin.from('tenant_users').delete().eq('auth_user_id', userId);
    } catch {
      // ignore optional sync error
    }

    return res.status(200).json({
      ok: true,
      userId,
      message: `Deleted staff account ${targetProfile.email || userId} from Supabase Auth and database.`,
    });
  } catch (err) {
    console.error('POST /api/staff/delete error:', err);
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Internal server error.',
    });
  }
}
