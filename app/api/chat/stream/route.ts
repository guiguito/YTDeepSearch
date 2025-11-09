import { NextRequest } from 'next/server';
import { ai, getModel, MODEL_CONFIGS } from '@/lib/ai/config';
import { getMultipleTranscripts } from '@/lib/services/transcript';
import { ChatRequest } from '@/types';
import { ModelId } from '@/lib/context/AppContext';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as ChatRequest & { modelId?: ModelId };
    const { message, context, history, modelId, personalization } = body;
    
    // Log received personalization data
    console.log('\n=== CHAT STREAM API RECEIVED ===');
    console.log('Personalization:', personalization);
    console.log('Has identity:', !!personalization?.identity);
    console.log('Has writingStyle:', !!personalization?.writingStyle);
    console.log('=== END CHAT STREAM API ===\n');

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

    // Prepare video information with transcripts
    const videosWithTranscripts = context.videos.map((video) => {
      const transcript = transcripts.get(video.id);
      return {
        id: video.id,
        title: video.title,
        channelName: video.channelName,
        transcript: transcript?.transcript || 'No transcript available',
      };
    });

    // Build conversation history
    const conversationHistory = (history || [])
      .slice(-5) // Last 5 messages for context
      .map(msg => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
      .join('\n');
    
    // Build personalization context if provided
    let personalizationContext = '';
    if (personalization?.identity || personalization?.writingStyle) {
      personalizationContext = '\n\nPersonalization Context:';
      if (personalization.identity) {
        personalizationContext += `\nAbout the User: ${personalization.identity}`;
      }
      if (personalization.writingStyle) {
        personalizationContext += `\nPreferred Communication Style: ${personalization.writingStyle}`;
      }
      personalizationContext += '\n\nIMPORTANT: You MUST adapt your responses to match this context and style. This is a critical requirement.';
      
      console.log('=== CHAT STREAM PERSONALIZATION INJECTED ===');
      console.log('Personalization Context:', personalizationContext);
    } else {
      console.log('=== CHAT STREAM NO PERSONALIZATION ===');
    }

    const prompt = `You are a helpful AI assistant with access to YouTube video transcripts on the topic: "${context.topic}".${personalizationContext}

Available Videos:
${videosWithTranscripts
  .map(
    (v, i) => `${i + 1}. "${v.title}" by ${v.channelName}
   Transcript: ${v.transcript.substring(0, 5000)}...`
  )
  .join('\n---\n')}

${conversationHistory ? `\nPrevious Conversation:\n${conversationHistory}\n` : ''}

User Question: ${message}

Please provide a helpful, accurate response based on the video content. If the information isn't in the videos, say so. Use markdown formatting for better readability.`;

    const model = getModel(modelId);

    // Create a streaming response
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // Use Genkit's streaming API
          const { stream: genkitStream } = await ai.generateStream({
            model,
            prompt,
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
