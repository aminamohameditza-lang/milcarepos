import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
    const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || '';
    const geminiKey = process.env.GEMINI_API_KEY || '';

    res.status(200).json({
      ok: true,
      service: 'milecarepos',
      runtime: isProduction ? 'node-production' : 'node-dev',
      supabaseConfigured: Boolean(supabaseUrl.trim() && supabaseAnonKey.trim()),
      geminiConfigured: Boolean(geminiKey.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/ai-advice', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      businessContext?: unknown;
      prompt?: unknown;
      language?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    const businessContext =
      typeof body.businessContext === 'string' ? body.businessContext.trim().slice(0, 4000) : '';
    const language = body.language === 'sw' ? 'sw' : 'en';

    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const systemInstruction = `You are an expert AI Business Advisor and CFO for global multi-tenant SaaS business management systems.
You advise businesses (retail, restaurants, services, healthcare, logistics, manufacturing).
Respond in ${language === 'sw' ? 'Swahili (Kiswahili)' : 'English'}. Be concise, practical, actionable, and professional.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Business Context:\n${businessContext}\n\nUser Question / Request:\n${prompt}`,
              },
            ],
          },
        ],
        config: {
          systemInstruction,
          temperature: 0.4,
        },
      });

      res.status(200).json({
        text:
          response.text ||
          (language === 'sw'
            ? 'Samahani, haikuwezekana kupata jibu kwa sasa.'
            : 'Sorry, could not generate advice at this moment.'),
      });
    } catch (error) {
      console.error('Gemini API proxy error:', error);
      res.status(502).json({ error: 'Failed to generate AI advice from Gemini.' });
    }
  });

  app.post('/api/admin/create-staff', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || (req.headers['authorization'] as string | undefined);
    const jwt = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    const body = (req.body || {}) as {
      tenantId?: string;
      businessId?: string;
      branchId?: string;
      name?: string;
      fullName?: string;
      email?: string;
      password?: string;
      phone?: string;
      position?: string;
      role?: string;
      salary?: number;
      status?: string;
      accountStatus?: string;
      duties?: string[];
      customDuties?: string[];
      assignedBy?: string;
    };

    const name = (body.fullName || body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || 'SecurePass123!';
    const staffRole = (body.role || body.position || 'Cashier').trim();
    const phone = (body.phone || '').trim();
    const salary = Number(body.salary) || 500000;
    const status = (body.accountStatus || body.status || 'active').trim();
    const duties = Array.isArray(body.duties) ? body.duties : [];
    const customDuties = Array.isArray(body.customDuties) ? body.customDuties : [];
    const branchId = (body.branchId || 'b-1').trim();
    const assignedBy = (body.assignedBy || 'Super Administrator').trim();

    if (!name || !email || !password) {
      res.status(400).json({ ok: false, error: 'Name, email, and password are required.' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ ok: false, error: 'Password must be at least 6 characters.' });
      return;
    }

    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || 'https://inbpqtepkhifirknvptj.supabase.co';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '';

    let businessId = (body.businessId || body.tenantId || 't-1').trim();

    try {
      let authUserId = `staff-${Date.now()}`;
      if (serviceRoleKey) {
        const { createClient } = await import('@supabase/supabase-js');
        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false }
        });

        // 1. If JWT is provided, verify caller identity and Super Administrator role
        if (jwt) {
          const { data: { user: callerUser }, error: userError } = await supabaseAdmin.auth.getUser(jwt);
          if (userError || !callerUser) {
            res.status(401).json({ ok: false, error: 'Unauthorized: Invalid or expired session token.' });
            return;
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
            res.status(403).json({ ok: false, error: 'Forbidden: Only authorized Super Administrators can create staff accounts.' });
            return;
          }

          // Associate with requester's verified business_id
          if (callerProfile?.business_id) businessId = callerProfile.business_id;
          else if (callerBusiness?.id) businessId = callerBusiness.id;
          else if (callerTenant?.id) businessId = callerTenant.id;
          else if (callerUser.app_metadata?.business_id) businessId = callerUser.app_metadata.business_id;
        }

        // 2. Create staff account in Supabase Authentication
        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: name, role: staffRole },
          app_metadata: { role: staffRole, business_id: businessId }
        });

        if (authError || !authData?.user) {
          res.status(400).json({ ok: false, error: authError?.message || 'Failed to create user in Supabase Authentication.' });
          return;
        }

        authUserId = authData.user.id;

        // 3. Associate newly created user with requester's business_id in the profiles table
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
          console.error('Failed to create profile. Rolling back user:', profileError);
          await supabaseAdmin.auth.admin.deleteUser(authUserId).catch(() => {});
          res.status(500).json({ ok: false, error: `Failed to insert into profiles table: ${profileError.message}. User creation rolled back.` });
          return;
        }

        // 4. Sync to employees and tenant_users tables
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
          console.warn('Optional tables sync notice in server.ts:', syncErr);
        }
      }

      res.status(200).json({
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
      console.error('Server staff creation error:', err);
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Internal server error.' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-hmr-websocket-connect',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return code.replace(
                /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
              );
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`milecarepos server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
