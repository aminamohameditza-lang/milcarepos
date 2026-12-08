import type { VercelRequest, VercelResponse } from '@vercel/node';
import { validateResetPasswordPayload } from '../../src/utils/staffAuthBackend.ts';
import {
  createSupabaseAdminClient,
  extractBearerToken,
  authenticateSuperAdminCaller,
  isValidUuid,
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
    const jwt = extractBearerToken(req.headers);
    const callerAuth = await authenticateSuperAdminCaller(supabaseAdmin, jwt);
    if (!callerAuth.ok) {
      return res.status(callerAuth.status).json({
        ok: false,
        ...(callerAuth.code ? { code: callerAuth.code } : {}),
        error: callerAuth.error,
      });
    }

    const validation = validateResetPasswordPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({ ok: false, error: validation.error });
    }
    const { userId, newPassword } = validation.data;

    if (!isValidUuid(userId)) {
      return res.status(400).json({ ok: false, error: 'A valid staff UUID is required.' });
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
        error: 'Forbidden: Cannot reset password for staff belonging to another business.',
      });
    }

    const { error: resetErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: newPassword,
    });

    if (resetErr) {
      return res.status(400).json({
        ok: false,
        error: resetErr.message || 'Failed to update user password in Supabase Auth.',
      });
    }

    return res.status(200).json({
      ok: true,
      userId,
      message: `Password updated in Supabase Auth for ${targetProfile.email}.`,
    });
  } catch (err) {
    console.error('POST /api/staff/reset-password error:', err);
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Internal server error.',
    });
  }
}
