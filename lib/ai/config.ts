import { genkit } from 'genkit';
import { openAICompatible } from '@genkit-ai/compat-oai';

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';

// OpenRouter speaks the OpenAI chat-completions API, so Genkit's compat-oai
// plugin drives it. Any model name resolves dynamically as 'openrouter/<id>'.
export const ai = genkit({
  plugins: [
    openAICompatible({
      name: 'openrouter',
      apiKey: process.env.OPENROUTER_API_KEY,
      baseURL: OPENROUTER_BASE_URL,
    }),
  ],
});

export const MODEL = `openrouter/${process.env.OPENROUTER_MODEL}`;

// Per-transcript character caps for prompts
// (5 videos × 30k chars ≈ 40k tokens for chat, 5 × 60k ≈ 75k for generation).
export const CHAT_TRANSCRIPT_CHARS = 30_000;
export const GENERATE_TRANSCRIPT_CHARS = 60_000;

// compat-oai silently drops Genkit's `maxOutputTokens`; it only forwards unknown
// keys verbatim. So caps are written as the raw OpenAI `max_tokens`, and
// `reasoning` is OpenRouter's own param. Reasoning tokens count against the cap.
export const MODEL_CONFIGS = {
  smartSelection: {
    temperature: 0.3,
    // A full 20-video batch needs room for reasoning plus the JSON.
    max_tokens: 24000,
  },
  contentGeneration: {
    temperature: 0.7,
    max_tokens: 8000,
  },
  // A refine rewrites the whole document; at 8000 a long report comes back
  // truncated, and the client commits that truncation as a new version.
  contentRefine: {
    temperature: 0.6,
    max_tokens: 24000,
  },
  chat: {
    temperature: 0.6,
    max_tokens: 4000,
  },
  // Small JSON tasks (search queries, recommendations, icebreakers).
  recommendations: {
    temperature: 0.5,
    max_tokens: 4000,
    reasoning: { effort: 'low' },
  },
};

/**
 * Generate an image and return it as a data: URL.
 *
 * ponytail: direct fetch, not Genkit — compat-oai image models call
 * /images/generations; OpenRouter serves image models on /images instead.
 */
export async function generateImage(prompt: string): Promise<string> {
  const res = await fetch(`${OPENROUTER_BASE_URL}/images`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL_IMAGE,
      prompt,
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(`OpenRouter image error ${res.status}: ${data?.error?.message ?? res.statusText}`);
  }

  const image = data?.data?.[0];
  if (!image?.b64_json) throw new Error('No image data in response');
  return `data:${image.media_type ?? 'image/png'};base64,${image.b64_json}`;
}
