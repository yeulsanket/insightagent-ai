import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

let cachedClient = null;

export function isGeminiConfigured() {
  return Boolean(
    env.GEMINI_API_KEY &&
      env.GEMINI_API_KEY.trim().length > 10 &&
      env.GEMINI_API_KEY !== 'your_gemini_api_key_here'
  );
}

function getClient() {
  if (!isGeminiConfigured()) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedClient;
}

export async function generateJsonWithGemini(prompt, timeoutMs = 15000) {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL || 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });
    const text = (response.text || '').trim();
    if (!text) throw new Error('Empty response from Gemini');

    // Safely extract JSON even if wrapped in markdown fences
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(cleaned);
  } catch (err) {
    const msg = err?.message || String(err);
    const shortReason = msg.includes('free tier is not available')
      ? 'Gemini API project requires billing or a free-tier key (HTTP 403).'
      : msg.includes('429')
        ? 'Gemini API rate limit reached (HTTP 429).'
        : msg.slice(0, 140);
    const wrapped = new Error(shortReason);
    wrapped.originalError = err;
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
}
