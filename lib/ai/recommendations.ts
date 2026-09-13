import { ai, getModel, MODEL_CONFIGS } from './config';
import { SearchRecommendation } from '@/types';

// Generate search recommendations based on topic
export async function generateSearchRecommendations(
  topic: string,
  count: number = 5
): Promise<SearchRecommendation[]> {
  const model = getModel(undefined, true); // Force Flash for recommendations

  const prompt = `The user just searched YouTube for "${topic}" and is looking at the results. Suggest ${count} follow-up searches that widen or deepen their learning.

Rules:
- None may be a rewording of "${topic}" itself. Each opens a distinct door: a prerequisite, a sub-topic, a common mistake, a comparison with an alternative, a real-world application, an advanced technique.
- 2-6 words, no years, no filler. Same language as the topic.
- reason: ≤12 words, says what the learner gains.

Output JSON: [ { "query": string, "reason": string } ]`;

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.recommendations,
      output: {
        format: 'json',
      },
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
