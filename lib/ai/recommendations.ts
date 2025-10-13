import { ai, getModel, MODEL_CONFIGS } from './config';
import { SearchRecommendation } from '@/types';

// Generate search recommendations based on topic
export async function generateSearchRecommendations(
  topic: string,
  count: number = 5
): Promise<SearchRecommendation[]> {
  const model = getModel(undefined, true); // Force Flash for recommendations

  const prompt = `You are an expert at helping people learn new topics through YouTube videos.

Topic: "${topic}"

Task: Generate ${count} refined search queries that would help someone learn more about "${topic}". 

The recommendations should:
1. Cover different angles or subtopics
2. Progress from beginner to more advanced concepts
3. Include practical and theoretical perspectives
4. Be specific enough to find relevant videos
5. Be diverse and complementary to each other

IMPORTANT: Return ONLY a JSON array. Do not include any explanatory text before or after the JSON.

JSON structure:
[
  {
    "query": "specific search query",
    "reason": "brief explanation of what this search will help with"
  }
]

Example output:
[
  {
    "query": "${topic} for beginners tutorial",
    "reason": "Find introductory content to build foundational understanding"
  }
]`;

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.recommendations,
      output: {
        format: 'json',
      },
    });

    console.log('AI Recommendations Response:', {
      hasText: !!response.text,
      textLength: response.text?.length || 0,
      textPreview: response.text?.substring(0, 200)
    });

    // Check if response text is empty or invalid
    if (!response.text || response.text.trim() === '') {
      console.warn('Empty response from AI for search recommendations');
      throw new Error('Empty AI response');
    }

    // Extract JSON from response (AI might wrap it in text)
    let jsonText = response.text.trim();
    
    // Try to find JSON array in the response
    const jsonArrayMatch = jsonText.match(/\[\s*\{[\s\S]*\}\s*\]/);
    if (jsonArrayMatch) {
      jsonText = jsonArrayMatch[0];
    }

    // Try to parse the JSON
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (parseError) {
      console.error('Failed to parse AI response:', response.text);
      console.error('Extracted JSON text:', jsonText);
      throw parseError;
    }

    // Validate the parsed result
    if (!Array.isArray(parsed) || parsed.length === 0) {
      console.warn('Invalid AI response format:', parsed);
      throw new Error('Invalid response format');
    }

    return parsed as SearchRecommendation[];
  } catch (error) {
    console.error('Error generating search recommendations:', error);
    // Fallback recommendations
    return [
      { query: `${topic} tutorial`, reason: 'Find comprehensive tutorials' },
      { query: `${topic} for beginners`, reason: 'Start with basics' },
      { query: `${topic} advanced techniques`, reason: 'Explore advanced concepts' },
      { query: `${topic} best practices`, reason: 'Learn professional approaches' },
      { query: `${topic} examples`, reason: 'See practical demonstrations' },
    ].slice(0, count);
  }
}
