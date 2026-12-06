import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || '';
  const geminiKey = process.env.GEMINI_API_KEY || '';

  return res.status(200).json({
    ok: true,
    service: 'milecarepos',
    runtime: process.env.VERCEL ? 'vercel' : 'node',
    supabaseConfigured: Boolean(supabaseUrl.trim() && supabaseAnonKey.trim()),
    geminiConfigured: Boolean(geminiKey.trim()),
    timestamp: new Date().toISOString(),
  });
}
