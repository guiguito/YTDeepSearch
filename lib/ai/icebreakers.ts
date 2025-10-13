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

  const videoTitles = videos.map(v => v.title).join('\n- ');

  const prompt = `You are an expert at generating engaging conversation starters about educational video content.

Topic: "${topic}"

Available Videos:
- ${videoTitles}

Task: Generate 4 diverse icebreaker questions that would help users start meaningful conversations about this content. The questions should:

1. Be specific to the topic and video content
2. Encourage exploration and deeper understanding
3. Be natural and conversational
4. Cover different angles (overview, specific details, comparisons, practical applications)

Categories:
- overview: Questions about general understanding or summaries
- specific: Questions about specific concepts or details mentioned
- comparison: Questions comparing different viewpoints or approaches
- practical: Questions about real-world applications or implications

Return your response as a JSON array with this structure:
[
  {
    "question": "the actual question text",
    "category": "overview|specific|comparison|practical"
  }
]

Keep questions under 100 characters and make them engaging.`;

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.chat,
      output: {
        format: 'json',
      },
    });

    return JSON.parse(response.text) as Icebreaker[];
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