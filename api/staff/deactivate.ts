import type { VercelRequest, VercelResponse } from '@vercel/node';
import { validateDeactivateStaffPayload } from '../../src/utils/staffAuthBackend.ts';
import {
  createSupabaseAdminClient,
  extractBearerToken,
  authenticateSuperAdminCaller,
  isValidUuid,
  prepareStaffApiHeaders,
  sendMethodNotAllowed,
} from '../_lib/supabaseAdmin.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  prepareStaffApiHeaders(res, ['POST', 'PATCH']);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST' && req.method !== 'PATCH') {
    return sendMethodNotAllowed(req, res, ['POST', 'PATCH']);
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

    const validation = validateDeactivateStaffPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({ ok: false, error: validation.error });
    }
    const { userId, accountStatus } = validation.data;

    if (!isValidUuid(userId)) {
      return res.status(400).json({ ok: false, error: 'A valid staff UUID is required.' });
    }

    if (userId === callerAuth.callerUserId && accountStatus !== 'active') {
      return res.status(400).json({
        ok: false,
        error: 'You cannot deactivate or suspend your own Super Administrator account.',
      });
    }

    const { data: targetProfile, error: fetchErr } = await supabaseAdmin
      .from('profiles')
      .select('id, email, business_id')
      .eq('id', userId)
      .maybeSingle();

    if (fetchErr || !targetProfile) {
      return res.status(404).json({ ok: false, error: 'Staff profile not found.' });
    }

    if (String(targetProfile.business_id) !== String(callerAuth.businessId)) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: Cannot alter staff belonging to another business.',
      });
    }

    if (accountStatus !== 'active') {
      const { data: ownedBiz } = await supabaseAdmin
        .from('businesses')
        .select('id')
        .eq('id', callerAuth.businessId)
        .eq('owner_id', userId)
        .maybeSingle();

      if (ownedBiz) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: The business owner account cannot be deactivated or suspended.',
        });
      }
    }

    const { error: profileErr } = await supabaseAdmin
      .from('profiles')
      .update({ account_status: accountStatus })
      .eq('id', userId);

    if (profileErr) {
      return res.status(500).json({
        ok: false,
        error: `Failed to update account_status: ${profileErr.message}`,
      });
    }

    const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      ban_duration: accountStatus === 'active' ? 'none' : '876000h',
    });

    if (banErr) {
      return res.status(500).json({
        ok: false,
        error: `Updated profile status, but Supabase Auth update failed: ${banErr.message}`,
      });
    }

    try {
      await supabaseAdmin.from('employees').update({ status: accountStatus }).eq('id', userId);
    } catch {
      // ignore optional sync error
    }

    return res.status(200).json({
      ok: true,
      userId,
      accountStatus,
      message:
        accountStatus === 'active'
          ? `Reactivated staff account ${targetProfile.email}.`
          : `Account ${targetProfile.email} marked as ${accountStatus} and blocked in Supabase Auth.`,
    });
  } catch (err) {
    console.error('POST /api/staff/deactivate error:', err);
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Internal server error.',
    });
  }
}
