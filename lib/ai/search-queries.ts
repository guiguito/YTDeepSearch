import { ai, getModel, MODEL_CONFIGS } from './config';

export interface GeneratedSearchQuery {
  query: string;
  reason: string;
  type: 'direct' | 'foundational' | 'practical' | 'advanced';
}

export interface SearchQueryResult {
  queries: GeneratedSearchQuery[];
  isDirect: boolean; // True if user intent is already a specific search
}

// Generate smart search queries based on user's learning goal
export async function generateSearchQueries(
  userInput: string
): Promise<SearchQueryResult> {
  const model = getModel(undefined, true); // Force Flash for query generation

  const prompt = `You write YouTube search queries for someone who wants to learn something.

User input: "${userInput}"

Return 2-3 queries. Rules:
- Each query targets a DIFFERENT sub-question of the topic. Not a beginner→advanced ladder.
- 2-6 words. No years, no "best/ultimate/full course", no quotes or search operators.
- Same language as the user input.
- Prefer queries that surface hands-on, practical videos.

Directness:
- isDirect = true when the input already reads like a YouTube search: a concrete subject plus an intent word (tutorial, how to, explained, review, vs, course…) or a specific named thing (a tool, a paper, a song).
- isDirect = false for vague or aspirational input ("learn X", "get better at X", a single broad word).
- If isDirect: the first query has type "direct" and closely matches the input. Exactly one "direct" query.
- If not isDirect: no "direct" query.

Types: direct | foundational (core concepts) | practical (projects, examples, real usage) | advanced (deep dives, edge cases).

Output JSON:
{ "isDirect": boolean, "queries": [ { "query": string, "reason": string (≤12 words), "type": string } ] }

Example — input "React hooks tutorial":
{ "isDirect": true, "queries": [
  { "query": "React hooks tutorial", "reason": "Direct search as requested", "type": "direct" },
  { "query": "React custom hooks examples", "reason": "Real-world hook patterns", "type": "practical" } ] }

Example — input "learn photography":
{ "isDirect": false, "queries": [
  { "query": "camera settings explained", "reason": "Aperture, shutter, ISO fundamentals", "type": "foundational" },
  { "query": "photography composition tips", "reason": "Framing and light in practice", "type": "practical" } ] }`;

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.recommendations,
      output: {
        format: 'json',
      },
    });

    if (!response.text || response.text.trim() === '') {
      console.warn('Empty response from AI for search queries');
      throw new Error('Empty AI response');
    }

    // Extract JSON from response
    let jsonText = response.text.trim();
    const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonText = jsonMatch[0];
    }

    let parsed: SearchQueryResult;
    try {
      parsed = JSON.parse(jsonText);
    } catch (parseError) {
      console.error('Failed to parse AI response:', response.text);
      console.error('Extracted JSON text:', jsonText);
      throw parseError;
    }

    // Validate response
    if (!parsed.queries || !Array.isArray(parsed.queries) || parsed.queries.length === 0) {
      throw new Error('Invalid response format');
    }

    // Enforce maximum of 3 queries
    if (parsed.queries.length > 3) {
      console.warn(`AI generated ${parsed.queries.length} queries (max 3 allowed), limiting to 3`);
      parsed.queries = parsed.queries.slice(0, 3);
    }

    return parsed;
  } catch (error) {
    console.error('Error generating search queries:', error);
    // Fallback: treat as direct search
    return {
      isDirect: true,
      queries: [
        {
          query: userInput,
          reason: 'Direct search (AI generation failed)',
          type: 'direct',
        },
      ],
    };
  }
}
