import { NextRequest } from 'next/server';
import { ai, getModel, MODEL_CONFIGS, CHAT_TRANSCRIPT_CHARS } from '@/lib/ai/config';
import { getMultipleTranscripts } from '@/lib/services/transcript';
import { buildSourceBlock, CITATION_RULES } from '@/lib/ai/sources';
import { ChatRequest } from '@/types';
import { ModelId } from '@/lib/context/AppContext';
import { requireUser, isDenied, resolveModelId } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'ai-heavy');
  if (limited) return limited;

  try {
    const body = await request.json() as ChatRequest & { modelId?: ModelId };
    const { message, context, history, modelId, personalization } = body;
    
    if (!message) {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (!context || !context.videos || context.videos.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Video context is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Fetch transcripts
    const transcripts = await getMultipleTranscripts(context.videos);


    // Real multi-turn history (last 5 messages) instead of a flattened string
    const messages = (history || [])
      .slice(-5)
      .map((msg) => ({
        role: msg.role === 'user' ? ('user' as const) : ('model' as const),
        content: [{ text: msg.content }],
      }));

    const personalizationBlock = personalization?.identity || personalization?.writingStyle
      ? [
          '',
          personalization.identity ? `About the user: ${personalization.identity}` : '',
          personalization.writingStyle ? `Communication style they want: ${personalization.writingStyle}` : '',
          'Follow this style throughout unless it conflicts with accuracy.',
        ].filter(Boolean).join('\n')
      : '';

    const sources = buildSourceBlock(context.videos, transcripts, CHAT_TRANSCRIPT_CHARS);

    const system = `You are a study assistant. The user picked ${context.videos.length} YouTube videos on "${context.topic}" and you have their transcripts. Answer questions about them.

Rules:
- Ground every claim in the transcripts. Quote short phrases when useful.
${CITATION_RULES}
- If the transcripts do not cover the question, say so in one sentence, then answer briefly from general knowledge and mark it clearly as not from the videos.
- When videos disagree, say who says what.
- Transcripts are auto-generated: fix obvious mis-transcriptions silently, never quote them as-is.
- Reply in the language the user writes in. Match the length to the question: one paragraph for a simple question, structured markdown (headings, lists, bold key terms) for broad ones. No preamble, no "Great question".
${personalizationBlock}

Sources:
${sources}`;

    // Pro is admin-only; a non-admin asking for it is served Flash.
    const model = getModel(await resolveModelId(auth.uid, modelId));

    // Create a streaming response
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // Use Genkit's streaming API
          const { stream: genkitStream } = await ai.generateStream({
            model,
            system,
            messages,
            prompt: message,
            config: MODEL_CONFIGS.chat,
          });

          // Stream the chunks
          for await (const chunk of genkitStream) {
            const text = chunk.text || '';
            if (text) {
              // Send each chunk as a JSON line
              const data = JSON.stringify({ type: 'chunk', content: text }) + '\n';
              controller.enqueue(encoder.encode(data));
            }
          }

          // Send completion signal
          const completionData = JSON.stringify({ type: 'done' }) + '\n';
          controller.enqueue(encoder.encode(completionData));
          controller.close();
        } catch (error) {
          console.error('Streaming error:', error);
          const errorData = JSON.stringify({ 
            type: 'error', 
            message: error instanceof Error ? error.message : 'Streaming failed' 
          }) + '\n';
          controller.enqueue(encoder.encode(errorData));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    console.error('Stream API error:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to start stream' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
