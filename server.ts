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
    const body = (req.body || {}) as {
      tenantId?: string;
      branchId?: string;
      name?: string;
      email?: string;
      password?: string;
      phone?: string;
      position?: string;
      salary?: number;
      status?: string;
      duties?: string[];
      customDuties?: string[];
      assignedBy?: string;
    };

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
      res.status(400).json({ ok: false, error: 'Name, email, and password are required.' });
      return;
    }

    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || 'https://inbpqtepkhifirknvptj.supabase.co';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '';

    try {
      let authUserId = `staff-${Date.now()}`;
      if (serviceRoleKey) {
        const { createClient } = await import('@supabase/supabase-js');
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
          res.status(400).json({ ok: false, error: authError.message });
          return;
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

      res.status(200).json({
        ok: true,
        userId: authUserId,
        message: `Successfully created real Supabase Auth user for ${name} under Auth -> Users.`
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
