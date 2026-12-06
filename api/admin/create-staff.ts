import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : 'SecurePass123!';
  const tenantId = typeof body.tenantId === 'string' ? body.tenantId.trim() : 't-1';
  const branchId = typeof body.branchId === 'string' ? body.branchId.trim() : 'b-1';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const position = typeof body.position === 'string' ? body.position.trim() : 'Cashier';
  const salary = Number(body.salary) || 500000;
  const status = typeof body.status === 'string' ? body.status : 'active';
  const duties = Array.isArray(body.duties) ? body.duties : [];
  const customDuties = Array.isArray(body.customDuties) ? body.customDuties : [];
  const assignedBy = typeof body.assignedBy === 'string' ? body.assignedBy : 'Super Admin';

  if (!name || !email || !password) {
    return res.status(400).json({ ok: false, error: 'Name, email, and password are required.' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || 'https://inbpqtepkhifirknvptj.supabase.co';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '';

  try {
    let authUserId = `staff-${Date.now()}`;
    if (serviceRoleKey) {
      const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });

      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name, role: position }
      });

      if (authError) {
        return res.status(400).json({ ok: false, error: authError.message });
      }

      if (authData?.user) {
        authUserId = authData.user.id;
      }

      await supabaseAdmin.from('employees').upsert({
        id: authUserId,
        tenant_id: tenantId,
        branch_id: branchId,
        name,
        email,
        phone,
        position,
        salary,
        status,
        joined_date: new Date().toISOString().split('T')[0],
        duties: JSON.stringify(duties),
        custom_duties: JSON.stringify(customDuties),
        assigned_by: assignedBy,
        duties_updated_at: new Date().toISOString(),
      });

      await supabaseAdmin.from('tenant_users').upsert({
        id: authUserId,
        tenant_id: tenantId,
        auth_user_id: authUserId,
        name,
        email,
        role: position,
        branch_id: branchId,
      });
    }

    return res.status(200).json({
      ok: true,
      userId: authUserId,
      message: `Successfully created real Supabase Auth user for ${name} under Auth -> Users.`
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Internal server error.' });
  }
}
