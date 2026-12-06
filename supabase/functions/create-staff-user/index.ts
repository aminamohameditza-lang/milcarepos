// Follow Deno and Supabase Edge Functions conventions
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req: Request) => {
  // Handle CORS preflight request
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ ok: false, error: 'Method not allowed. Use POST.' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const supabaseUrl =
      Deno.env.get('SUPABASE_URL') ||
      Deno.env.get('VITE_SUPABASE_URL') ||
      '';
    const serviceRoleKey =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
      Deno.env.get('SUPABASE_SERVICE_KEY') ||
      '';

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Edge Function secrets.',
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 1. Verify caller's JWT from Authorization header
    const authHeader = req.headers.get('Authorization') || req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Unauthorized: Missing or invalid Authorization Bearer header.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();

    // Create Supabase admin client with service_role key
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Authenticate the request sender using the JWT
    const {
      data: { user: callerUser },
      error: userAuthError,
    } = await supabaseAdmin.auth.getUser(jwt);

    if (userAuthError || !callerUser) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Unauthorized: ${userAuthError?.message || 'Invalid or expired authentication token.'}`,
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 2. Verify caller is a Super Administrator and retrieve their business_id
    // Query profiles table
    const { data: callerProfile } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', callerUser.id)
      .maybeSingle();

    // Query businesses table
    const { data: callerBusiness } = await supabaseAdmin
      .from('businesses')
      .select('*')
      .eq('owner_id', callerUser.id)
      .maybeSingle();

    // Query tenants table (milecarepos multi-tenant store)
    const { data: callerTenant } = await supabaseAdmin
      .from('tenants')
      .select('*')
      .or(`owner_user_id.eq.${callerUser.id},email.eq.${callerUser.email}`)
      .maybeSingle();

    const callerEmail = (callerUser.email || '').toLowerCase().trim();
    const callerRole = (
      callerProfile?.role_id ||
      callerProfile?.role ||
      callerUser.app_metadata?.role ||
      callerUser.user_metadata?.role ||
      ''
    ).toLowerCase();

    const isPlatformAdmin = callerEmail === 'admin@milecarepos.com';
    const isSuperAdmin =
      isPlatformAdmin ||
      callerRole.includes('super') ||
      callerRole.includes('admin') ||
      callerRole.includes('owner') ||
      Boolean(callerBusiness) ||
      Boolean(callerTenant);

    if (!isSuperAdmin) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Forbidden: Only authorized Super Administrators can create staff accounts.',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Resolve the requester's business_id (strictly prevent spoofing other businesses)
    const requesterBusinessId =
      callerProfile?.business_id ||
      callerBusiness?.id ||
      callerTenant?.id ||
      callerUser.app_metadata?.business_id ||
      't-1';

    // 3. Parse request payload
    const body = await req.json().catch(() => ({}));
    const name = (body.full_name || body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password;
    const phone = (body.phone || '').trim();
    const staffRole = (body.role || body.position || 'cashier').trim();
    const duties = Array.isArray(body.duties) ? body.duties : [];
    const customDuties = Array.isArray(body.custom_duties || body.customDuties)
      ? body.custom_duties || body.customDuties
      : [];
    const branchId = body.branch_id || body.branchId || 'b-1';
    const accountStatus = body.account_status || body.status || 'active';

    if (!name || !email || !password) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Full name, email address, and password are required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (password.length < 6) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Password must be at least 6 characters long.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. Create real Auth user using supabaseAdmin.auth.admin.createUser
    const { data: newAuthData, error: createAuthError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: name,
        role: staffRole,
      },
      app_metadata: {
        role: staffRole,
        business_id: requesterBusinessId,
      },
    });

    if (createAuthError || !newAuthData?.user) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: createAuthError?.message || 'Failed to create user in Supabase Authentication.',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const newUserId = newAuthData.user.id;

    // 5. Associate the new user with the requester's business_id in the profiles table
    const profilePayload = {
      id: newUserId,
      full_name: name,
      email,
      phone,
      business_id: requesterBusinessId,
      role_id: staffRole,
      account_status: accountStatus,
      created_at: new Date().toISOString(),
    };

    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert(profilePayload);

    if (profileError) {
      // Rollback newly created Auth user if database profile insertion fails
      console.error('Failed to create profile record. Rolling back user creation:', profileError);
      await supabaseAdmin.auth.admin.deleteUser(newUserId).catch(() => {});
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Database error while creating staff profile: ${profileError.message}. Rolled back Auth account.`,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 6. Sync to employees and tenant_users tables for backward compatibility
    await supabaseAdmin.from('employees').upsert({
      id: newUserId,
      tenant_id: requesterBusinessId,
      branch_id: branchId,
      name,
      email,
      phone,
      position: staffRole,
      salary: Number(body.salary) || 500000,
      status: accountStatus,
      joined_date: new Date().toISOString().split('T')[0],
      duties: JSON.stringify(duties),
      custom_duties: JSON.stringify(customDuties),
      assigned_by: callerUser.email || 'Super Administrator',
      duties_updated_at: new Date().toISOString(),
    }).catch((e: unknown) => console.warn('Sync to employees table notice:', e));

    await supabaseAdmin.from('tenant_users').upsert({
      id: newUserId,
      tenant_id: requesterBusinessId,
      auth_user_id: newUserId,
      name,
      email,
      role: staffRole,
      branch_id: branchId,
    }).catch((e: unknown) => console.warn('Sync to tenant_users table notice:', e));

    return new Response(
      JSON.stringify({
        ok: true,
        userId: newUserId,
        user: {
          id: newUserId,
          email,
          full_name: name,
          role: staffRole,
          business_id: requesterBusinessId,
          account_status: accountStatus,
        },
        message: `Successfully created staff account for ${name} (${staffRole}) in Supabase Authentication and associated with business ${requesterBusinessId} in profiles.`,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error in create-staff-user Edge Function:', error);
    return new Response(
      JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : 'Internal server error.',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
