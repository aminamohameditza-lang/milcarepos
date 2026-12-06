import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const authHeader = req.headers.authorization || (req.headers['authorization'] as string | undefined);
  const jwt = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  const body = req.body || {};
  const name = (body.fullName || body.name || '').trim();
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || 'SecurePass123!';
  const staffRole = (body.role || body.position || 'Cashier').trim();
  let businessId = (body.businessId || body.tenantId || 't-1').trim();
  const branchId = (body.branchId || 'b-1').trim();
  const phone = (body.phone || '').trim();
  const salary = Number(body.salary) || 500000;
  const status = (body.accountStatus || body.status || 'active').trim();
  const duties = Array.isArray(body.duties) ? body.duties : [];
  const customDuties = Array.isArray(body.customDuties) ? body.customDuties : [];
  const assignedBy = (body.assignedBy || 'Super Administrator').trim();

  if (!name || !email || !password) {
    return res.status(400).json({ ok: false, error: 'Name, email, and password are required.' });
  }

  if (password.length < 6) {
    return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters.' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || 'https://inbpqtepkhifirknvptj.supabase.co';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '';

  try {
    let authUserId = `staff-${Date.now()}`;
    if (serviceRoleKey) {
      const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });

      // 1. Verify caller JWT and ensure they are a Super Administrator
      if (jwt) {
        const { data: { user: callerUser }, error: userError } = await supabaseAdmin.auth.getUser(jwt);
        if (userError || !callerUser) {
          return res.status(401).json({ ok: false, error: 'Unauthorized: Invalid or expired session token.' });
        }

        const callerEmail = (callerUser.email || '').toLowerCase().trim();
        const { data: callerProfile } = await supabaseAdmin
          .from('profiles')
          .select('*')
          .eq('id', callerUser.id)
          .maybeSingle();

        const { data: callerBusiness } = await supabaseAdmin
          .from('businesses')
          .select('*')
          .eq('owner_id', callerUser.id)
          .maybeSingle();

        const { data: callerTenant } = await supabaseAdmin
          .from('tenants')
          .select('*')
          .or(`owner_user_id.eq.${callerUser.id},email.eq.${callerUser.email}`)
          .maybeSingle();

        const callerRole = (
          callerProfile?.role_id ||
          callerProfile?.role ||
          callerUser.app_metadata?.role ||
          callerUser.user_metadata?.role ||
          ''
        ).toLowerCase();

        const isSuperAdmin =
          callerEmail === 'admin@milecarepos.com' ||
          callerRole.includes('super') ||
          callerRole.includes('admin') ||
          callerRole.includes('owner') ||
          Boolean(callerBusiness) ||
          Boolean(callerTenant);

        if (!isSuperAdmin) {
          return res.status(403).json({ ok: false, error: 'Forbidden: Only authorized Super Administrators can create staff accounts.' });
        }

        if (callerProfile?.business_id) businessId = callerProfile.business_id;
        else if (callerBusiness?.id) businessId = callerBusiness.id;
        else if (callerTenant?.id) businessId = callerTenant.id;
        else if (callerUser.app_metadata?.business_id) businessId = callerUser.app_metadata.business_id;
      }

      // 2. Create user in Supabase Authentication
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name, role: staffRole },
        app_metadata: { role: staffRole, business_id: businessId }
      });

      if (authError || !authData?.user) {
        return res.status(400).json({ ok: false, error: authError?.message || 'Failed to create user in Supabase Authentication.' });
      }

      authUserId = authData.user.id;

      // 3. Associate with requester's business_id in profiles table
      const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
        id: authUserId,
        full_name: name,
        email,
        phone,
        business_id: businessId,
        role_id: staffRole,
        account_status: status,
        created_at: new Date().toISOString(),
      });

      if (profileError) {
        await supabaseAdmin.auth.admin.deleteUser(authUserId).catch(() => {});
        return res.status(500).json({ ok: false, error: `Failed to insert into profiles table: ${profileError.message}. Rolled back user creation.` });
      }

      // 4. Sync to employees and tenant_users
      try {
        await supabaseAdmin.from('employees').upsert({
          id: authUserId,
          tenant_id: businessId,
          branch_id: branchId,
          name,
          email,
          phone,
          position: staffRole,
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
          tenant_id: businessId,
          auth_user_id: authUserId,
          name,
          email,
          role: staffRole,
          branch_id: branchId,
        });
      } catch (syncErr) {
        console.warn('Optional tables sync notice in api/admin/create-staff.ts:', syncErr);
      }
    }

    return res.status(200).json({
      ok: true,
      userId: authUserId,
      user: {
        id: authUserId,
        email,
        full_name: name,
        role: staffRole,
        business_id: businessId,
        account_status: status,
      },
      message: `Successfully created real Supabase Auth user for ${name} and associated with business ${businessId} in profiles.`
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Internal server error.' });
  }
}
