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

  const mountVercelHandler =
    (
      loadHandler: () => Promise<{
        default: (req: any, res: any) => Promise<unknown> | unknown;
      }>
    ) =>
    async (req: Request, res: Response) => {
      try {
        const mod = await loadHandler();
        await mod.default(req, res);
      } catch (err) {
        console.error('Staff API route error:', err);
        if (!res.headersSent) {
          res.status(500).json({
            ok: false,
            error: err instanceof Error ? err.message : 'Internal server error.',
          });
        }
      }
    };

  app.all('/api/staff/create', mountVercelHandler(() => import('./api/staff/create.ts')));
  app.all('/api/staff/debug', mountVercelHandler(() => import('./api/staff/debug.ts')));
  app.all('/api/staff/update', mountVercelHandler(() => import('./api/staff/update.ts')));
  app.all('/api/staff/deactivate', mountVercelHandler(() => import('./api/staff/deactivate.ts')));
  app.all('/api/staff/reset-password', mountVercelHandler(() => import('./api/staff/reset-password.ts')));
  app.all('/api/staff/delete', mountVercelHandler(() => import('./api/staff/delete.ts')));
  app.all('/api/admin/create-staff', mountVercelHandler(() => import('./api/staff/create.ts')));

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
