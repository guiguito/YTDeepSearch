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

  const prompt = `You are an expert at generating effective YouTube search queries for learning.

User Input: "${userInput}"

Task: Generate 2-3 diverse search queries that help the user learn about this topic.

Rules:
1. **Query Diversity**: Generate queries that cover DIFFERENT ASPECTS, not a linear beginner→advanced progression
2. **Smart Specificity**: Keep queries specific enough to surface focused, high-quality videos, but avoid ultra-narrow phrases that are likely to return only a handful of results (for example overly long "full course 2024" style queries).
3. **Direct Intent**: If the input is already a specific search (e.g., "React hooks tutorial"), include it as-is FIRST, then add 1-2 related queries.
4. **Practical Focus**: Prefer queries that find hands-on, practical content over pure theory
5. **Avoid Redundancy**: Each query should explore a distinctly different angle
6. **MAXIMUM 3 queries total** - quality over quantity

Query Types:
- **direct**: User's exact search intent (use when input is already specific)
- **foundational**: Core concepts and fundamentals
- **practical**: Hands-on examples, projects, real-world usage
- **advanced**: Deep dives, edge cases, optimization

Directness & type rules:
- Set "isDirect" to true if the user input already looks like a concrete YouTube search query (for example it includes a clear topic and/or words like "tutorial", "course", "guide", "examples", or "how to"). Otherwise set "isDirect" to false.
- When "isDirect" is true:
  - Include exactly one query with "type": "direct" that closely matches the user input.
  - Put that direct query as the FIRST element in the "queries" array.
- When "isDirect" is false, do not use the "direct" type for any query.
- Never output more than one query with "type": "direct".

Return ONLY valid JSON (no markdown, no explanation):

{
  "isDirect": boolean,
  "queries": [
    {
      "query": "search text for YouTube",
      "reason": "what this query covers",
      "type": "direct" | "foundational" | "practical" | "advanced"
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
    },
    {
      "query": "React hooks examples and use cases",
      "reason": "Practical applications of hooks",
      "type": "practical"
    }
  ]
}

Input: "learn React"
Output:
{
  "isDirect": false,
  "queries": [
    {
      "query": "React tutorial",
      "reason": "Core React fundamentals and concepts",
      "type": "foundational"
    },
    {
      "query": "React project tutorial",
      "reason": "Building real applications with React",
      "type": "practical"
    },
    {
      "query": "React state management",
      "reason": "Managing complex application state",
      "type": "advanced"
    }
  ]
}

Input: "photography"
Output:
{
  "isDirect": false,
  "queries": [
    {
      "query": "photography basics tutorial",
      "reason": "Camera settings and fundamental techniques",
      "type": "foundational"
    },
    {
      "query": "photography composition tips",
      "reason": "Creating better photos with composition",
      "type": "practical"
    }
  ]
}`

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
