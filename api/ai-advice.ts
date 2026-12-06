import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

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
    return res.status(400).json({ error: 'Prompt is required.' });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
    });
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

    return res.status(200).json({
      text:
        response.text ||
        (language === 'sw'
          ? 'Samahani, haikuwezekana kupata jibu kwa sasa.'
          : 'Sorry, could not generate advice at this moment.'),
    });
  } catch (error) {
    console.error('Gemini API proxy error:', error);
    return res.status(502).json({
      error: 'Failed to generate AI advice from Gemini.',
    });
  }
}
