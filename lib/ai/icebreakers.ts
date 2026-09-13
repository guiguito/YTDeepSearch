import { ai, getModel, MODEL_CONFIGS } from './config';
import { SelectedVideo } from '@/types';

export interface Icebreaker {
  question: string;
  category: 'overview' | 'specific' | 'comparison' | 'practical';
}

// Generate smart icebreaker questions based on topic and videos
export async function generateIcebreakers(
  topic: string,
  videos: SelectedVideo[]
): Promise<Icebreaker[]> {
  const model = getModel(undefined, true); // Force Flash for icebreakers

  const videoList = videos
    .map((v) => `- "${v.title}" (${v.channelName}) — ${(v.description || '').slice(0, 200)}`)
    .join('\n');

  const prompt = `Write 4 opening questions a learner could ask an assistant that has read these videos on "${topic}".

Videos:
${videoList}

Rules:
- Exactly one question per category: overview, specific, comparison, practical.
- Each must be answerable from these videos specifically. Reference concrete things the titles/descriptions mention. No generic "what are the key concepts".
- comparison: only compare things these videos actually differ on (approach, tool, opinion). If they don't, compare two concepts within the topic.
- Written the way a user would type it. Under 90 characters. Same language as the topic.

Output JSON: [ { "question": string, "category": "overview" | "specific" | "comparison" | "practical" } ]`;

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.recommendations,
      output: {
        format: 'json',
      },
    });

    // The model occasionally wraps the array in prose or code fences; pull the
    // array out first, matching how smart-selection and search-queries parse.
    let jsonText = response.text?.trim() || '';
    const arrayMatch = jsonText.match(/\[\s*\{[\s\S]*\}\s*\]/);
    if (arrayMatch) jsonText = arrayMatch[0];

    const parsed = JSON.parse(jsonText) as Icebreaker[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('Empty or malformed icebreaker response');
    }
    return parsed;
  } catch (error) {
    console.error('Error generating icebreakers:', error);
    // Fallback icebreakers
    return [
      { question: `What are the key concepts about ${topic}?`, category: 'overview' },
      { question: `How does ${topic} work in practice?`, category: 'practical' },
      { question: `What are the main differences discussed?`, category: 'comparison' },
      { question: `Can you explain the specific details?`, category: 'specific' },
    ];
  }
}