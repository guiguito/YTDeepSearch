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

// Legacy function for backward compatibility
export function getDefaultModel() {
  return getModel();
}

// Model configuration presets
export const MODEL_CONFIGS = {
  smartSelection: {
    temperature: 0.3,
    maxOutputTokens: 4000,
  },
  contentGeneration: {
    temperature: 0.7,
    maxOutputTokens: 8000,
  },
  chat: {
    temperature: 0.6,
    maxOutputTokens: 4000,
  },
  recommendations: {
    temperature: 0.5,
    maxOutputTokens: 2000,
  },
};
