import { ai, getModel, MODEL_CONFIGS } from './config';

export interface GeneratedSearchQuery {
  query: string;
  reason: string;
  type: 'beginner' | 'intermediate' | 'advanced' | 'direct';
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

  const prompt = `You are an expert at understanding user learning intentions and generating effective YouTube search queries.

User Input: "${userInput}"

Task: Analyze the user's intent and generate appropriate YouTube search queries.

Rules:
1. If the input is ALREADY a specific search query (e.g., "React hooks tutorial", "Python pandas dataframe guide"), return it as-is with isDirect=true and only 1 query
2. If the input is a BROAD learning goal (e.g., "learn React", "understand machine learning", "get better at photography"), generate EXACTLY 2 or 3 targeted queries
3. For broad goals, create queries that progress from foundational to advanced
4. Make queries specific enough to find quality educational content
5. CRITICAL: NEVER generate more than 3 queries. If you generate more than 3, you have failed the task.

IMPORTANT: Return ONLY a JSON object. No explanatory text.

JSON structure:
{
  "isDirect": boolean,
  "queries": [
    {
      "query": "actual YouTube search query",
      "reason": "Brief explanation of what this covers",
      "type": "beginner" | "intermediate" | "advanced" | "direct"
    }
  ]
}

Examples:

Input: "React hooks tutorial"
Output:
{
  "isDirect": true,
  "queries": [
    {
      "query": "React hooks tutorial",
      "reason": "Direct search as requested",
      "type": "direct"
    }
  ]
}

Input: "learn React"
Output (MAXIMUM 3 queries):
{
  "isDirect": false,
  "queries": [
    {
      "query": "React beginner tutorial complete course",
      "reason": "Foundational introduction to React fundamentals",
      "type": "beginner"
    },
    {
      "query": "React hooks and state management explained",
      "reason": "Core React concepts for building applications",
      "type": "intermediate"
    },
    {
      "query": "React best practices and advanced patterns",
      "reason": "Production-ready techniques and optimization",
      "type": "advanced"
    }
  ]
}

IMPORTANT: The "queries" array must contain ONLY 1-3 items. Never more than 3.`

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.recommendations,
      output: {
        format: 'json',
      },
    });

    console.log('AI Search Queries Response:', {
      hasText: !!response.text,
      textLength: response.text?.length || 0,
      textPreview: response.text?.substring(0, 200)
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

    // Enforce maximum of 3 queries - if AI misbehaves, limit to 2 as punishment
    if (parsed.queries.length > 3) {
      console.warn(`AI generated ${parsed.queries.length} queries (too many!), limiting to 2`);
      parsed.queries = parsed.queries.slice(0, 2);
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
