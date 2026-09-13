import { NextRequest } from 'next/server';
import { ai, getModel, MODEL_CONFIGS, GENERATE_TRANSCRIPT_CHARS } from '@/lib/ai/config';
import { getMultipleTranscripts } from '@/lib/services/transcript';
import { buildSourceBlock, CITATION_RULES } from '@/lib/ai/sources';
import { ContentGenerationRequest } from '@/types';
import { ModelId } from '@/lib/context/AppContext';
import { ContentType, getContentTypeById } from '@/lib/ai/contentTypes';
import { requireUser, isDenied, resolveModelId } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

const FORMAT_RULES: Record<ContentType['category'], string> = {
  social: 'Hook in the first line. Short lines, one idea each. Plain language, no hashtags unless the format is Instagram. For a thread: number the posts, each ≤280 chars, last post sums up and names the sources. Do not use headings.',
  article: 'Compelling title, then a 2-sentence lede that states the payoff. H2 sections, short paragraphs, concrete examples from the videos. Close with a takeaway section. Target the length in the format description.',
  academic: 'Formal register, third person. Title, abstract (≤150 words), then structured sections. Attribute every claim to a source. No rhetorical questions, no marketing tone.',
  report: 'Executive Summary (2-3 paragraphs) → Key Concepts → Detailed Insights per source → Synthesis (agreements, contradictions, gaps) → Practical Takeaways → Sources.',
};

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'ai-heavy');
  if (limited) return limited;

  try {
    const body = await request.json() as ContentGenerationRequest & {
      contentType?: string;
      modelId?: ModelId;
      customInstructions?: string;
      refineInstruction?: string;
      currentContent?: string;
    };
    const { videos, topic, contentType: contentTypeId, modelId, personalization, customInstructions, refineInstruction, currentContent } = body;

    // Refining rewrites an existing draft rather than writing from scratch.
    const isRefine = !!(refineInstruction && currentContent);

    if (!videos || !Array.isArray(videos) || videos.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Videos array is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (!topic) {
      return new Response(
        JSON.stringify({ error: 'Topic is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Refines still get the transcripts, so "add more examples" or "expand
    // section 3" can pull in material rather than only reshuffling the draft.
    const transcripts = await getMultipleTranscripts(videos);


    const contentType = contentTypeId ? getContentTypeById(contentTypeId) : null;
    const category = contentType?.category ?? 'report';

    const personalizationBlock = personalization?.identity || personalization?.writingStyle
      ? [
          '',
          personalization.identity ? `About the author: ${personalization.identity}` : '',
          personalization.writingStyle ? `Writing style they want: ${personalization.writingStyle}` : '',
          'Follow this style throughout unless it conflicts with accuracy.',
        ].filter(Boolean).join('\n')
      : '';

    const sources = buildSourceBlock(videos, transcripts, GENERATE_TRANSCRIPT_CHARS);

    const system = `You turn YouTube video transcripts into written content. Work only from the sources below; never add facts they do not contain.
${CITATION_RULES}
Transcripts are auto-generated: fix obvious mis-transcriptions, do not quote them verbatim. Write in the language of the topic unless the style guide says otherwise. Output well-formed markdown only, no preamble or closing remarks about the task.
${personalizationBlock}

Topic: "${topic}"

Sources:
${sources}`;

    const prompt = isRefine
      ? [
          `Revise the ${contentType?.name || 'document'} below about "${topic}".`,
          `The change to make: ${refineInstruction}`,
          'Rules for the revision:',
          '- Apply the change and nothing else. Leave everything the instruction does not touch as it is.',
          '- Keep every [n @ m:ss] citation that still applies, and cite any new claim you add.',
          '- Keep the same format and structure unless the instruction asks to change it.',
          '- Output the complete revised document in markdown. No preamble, no commentary, no diff.',
          '',
          'Current draft:',
          currentContent,
        ].join('\n')
      : [
          contentType
            ? `Write a ${contentType.name} about "${topic}".\nFormat: ${contentType.description}.`
            : `Write a comprehensive report about "${topic}".`,
          FORMAT_RULES[category],
          customInstructions
            ? `Additional instructions from the user (these take priority over the format rules above): ${customInstructions}`
            : '',
        ].filter(Boolean).join('\n');

    // Pro is admin-only; a non-admin asking for it is served Flash.
    const model = getModel(await resolveModelId(auth.uid, modelId));

    // Create a streaming response
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // Use Genkit's streaming API
          const { stream: genkitStream, response } = await ai.generateStream({
            model,
            system,
            prompt,
            config: isRefine ? MODEL_CONFIGS.contentRefine : MODEL_CONFIGS.contentGeneration,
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

          // A token-capped response is cut mid-sentence. The client saves what it
          // received as a new version, so say so rather than letting `done` imply
          // the document is complete.
          const finishReason = (await response.catch(() => null))?.finishReason;
          const truncated = finishReason === 'length';

          const completionData = JSON.stringify({ type: 'done', truncated }) + '\n';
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
