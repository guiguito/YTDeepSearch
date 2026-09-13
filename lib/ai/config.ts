import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';
import { ModelId } from '@/lib/context/AppContext';

// Initialize Genkit with Google AI plugin
export const ai = genkit({
  plugins: [
    googleAI({
      apiKey: process.env.GOOGLE_AI_API_KEY,
    }),
  ],
});

// Gemini 3 model identifiers. The Genkit google-genai plugin accepts the
// 'googleai/<model>' string form, which it maps to 'models/<model>' for the API.
const GEMINI_3_FLASH = 'googleai/gemini-3-flash-preview';
const GEMINI_3_1_PRO = 'googleai/gemini-3.1-pro-preview';

// Get the configured model based on model ID or environment variable
export function getModel(modelId?: ModelId, forceFlash: boolean = false) {
  // Force Flash for specific use cases (query generation, smart selection, recommendations, icebreakers)
  if (forceFlash) {
    return GEMINI_3_FLASH;
  }

  const modelName = modelId || (process.env.GEMINI_MODEL as ModelId) || 'gemini-3-flash-preview';

  // Route Pro requests to Gemini 3.1 Pro, everything else to Gemini 3 Flash.
  if (modelName.includes('pro')) {
    return GEMINI_3_1_PRO;
  }

  return GEMINI_3_FLASH;
}

// Per-transcript character caps for prompts (Gemini 3 has a 1M-token window;
// 5 videos × 30k chars ≈ 40k tokens for chat, 5 × 60k ≈ 75k for generation).
export const CHAT_TRANSCRIPT_CHARS = 30_000;
export const GENERATE_TRANSCRIPT_CHARS = 60_000;

// Model configuration presets
export const MODEL_CONFIGS = {
  // Gemini 3 counts thinking tokens against maxOutputTokens, so caps must
  // leave room for thoughts or the JSON gets cut off (finishReason: length).
  smartSelection: {
    temperature: 0.3,
    // Gemini 3 counts internal reasoning against this budget. Analysing a full
    // 20-video batch can otherwise starve the JSON output and truncate it.
    maxOutputTokens: 24000,
  },
  contentGeneration: {
    temperature: 0.7,
    maxOutputTokens: 8000,
  },
  // A refine rewrites the whole document, so the cap has to cover the existing
  // draft plus Gemini 3's thinking tokens. At 8000 a long report comes back
  // truncated, and the client commits that truncation as a new version.
  contentRefine: {
    temperature: 0.6,
    maxOutputTokens: 24000,
  },
  chat: {
    temperature: 0.6,
    maxOutputTokens: 4000,
  },
  // Small JSON tasks (search queries, recommendations, icebreakers): low thinking is plenty.
  recommendations: {
    temperature: 0.5,
    maxOutputTokens: 4000,
    thinkingConfig: { thinkingLevel: 'LOW' as const },
  },
};
