export async function getBusinessAiAdvice(
  businessContext: string,
  prompt: string,
  language: 'en' | 'sw' = 'en'
): Promise<string> {
  try {
    const response = await fetch('/api/ai-advice', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        businessContext,
        prompt,
        language,
      }),
    });

    if (response.ok) {
      const data = (await response.json()) as { text?: string };
      if (data.text) {
        return data.text;
      }
    }
  } catch (error) {
    console.warn('Server AI proxy unavailable, returning offline guidance:', error);
  }

  if (language === 'sw') {
    return 'Ushauri wa AI wa milecarepos: Kulingana na takwimu za biashara yako, tunapendekeza kuongeza promosheni za wateja waaminifu na kufuatilia bidhaa zinazouzwa kwa kasi zaidi ili kuepuka kuisha kwa bidhaa ghalani. Weka GEMINI_API_KEY kwenye Vercel au AI Studio Secrets kwa ushauri wa moja kwa moja.';
  }
  return 'milecarepos Smart Business AI Recommendation: Based on your multi-branch operations, focus on restocking high-turnover SKUs and offering loyalty discounts for corporate and wholesale customers. Set GEMINI_API_KEY on the server (Vercel Environment Variables) for live AI insights.';
}
