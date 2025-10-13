import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/googleai';
import { ModelId } from '@/lib/context/AppContext';

// Initialize Genkit with Google AI plugin
export const ai = genkit({
  plugins: [
    googleAI({
      apiKey: process.env.GOOGLE_AI_API_KEY,
    }),
  ],
});

// Get the configured model based on model ID or environment variable
// Using the correct Google AI API model identifiers with googleai/ prefix
export function getModel(modelId?: ModelId, forceFlash: boolean = false) {
  // Force Flash for specific use cases (query generation, smart selection, recommendations, icebreakers)
  if (forceFlash) {
    return 'googleai/gemini-flash-latest';
  }
  
  const modelName = modelId || (process.env.GEMINI_MODEL as ModelId) || 'gemini-2.5-flash';
  
  // Return the Genkit model reference string
  // Genkit uses 'googleai/' prefix, which it converts to 'models/' for the API
  if (modelName.includes('pro')) {
    return 'googleai/gemini-2.5-pro'; // Gemini 2.5 Pro
  }
  
  return 'googleai/gemini-flash-latest'; // Gemini Flash Latest (points to 2.5)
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
