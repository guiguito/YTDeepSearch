import { NextRequest } from 'next/server';
import { ai, getModel, MODEL_CONFIGS } from '@/lib/ai/config';
import { getMultipleTranscripts } from '@/lib/services/transcript';
import { ContentGenerationRequest } from '@/types';
import { ModelId } from '@/lib/context/AppContext';
import { getContentTypeById } from '@/lib/ai/contentTypes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as ContentGenerationRequest & { contentType?: string; modelId?: ModelId; customInstructions?: string };
    const { videos, topic, contentType: contentTypeId, modelId, personalization, customInstructions } = body;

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

    // Fetch transcripts for all videos
    const transcripts = await getMultipleTranscripts(videos);

    // Prepare video information with transcripts
    const videosWithTranscripts = videos.map((video) => {
      const transcript = transcripts.get(video.id);
      return {
        id: video.id,
        title: video.title,
        description: video.description,
        channelName: video.channelName,
        duration: video.duration,
        url: video.url,
        transcript: transcript?.transcript || 'No transcript available',
        hasTranscript: !!transcript,
      };
    });

    const contentType = contentTypeId ? getContentTypeById(contentTypeId) : null;
    
    // Create content type-specific prompt
    let taskDescription = '';
    
    // If custom instructions provided, prioritize them
    if (customInstructions) {
      taskDescription = contentType
        ? `Create a ${contentType.name.toLowerCase()} about "${topic}". Focus on the following: ${customInstructions}`
        : `Create content about "${topic}". Focus on the following: ${customInstructions}`;
    } else if (contentType) {
      // Use default content type descriptions
      switch (contentType.category) {
        case 'social':
          taskDescription = `Create a ${contentType.name.toLowerCase()} about "${topic}". ${contentType.description}. Make it engaging, concise, and optimized for ${contentType.name.split('/')[0]} platform.`;
          break;
        case 'article':
          taskDescription = `Write a ${contentType.name.toLowerCase()} about "${topic}". ${contentType.description}. Make it informative, well-structured, and engaging for readers.`;
          break;
        case 'academic':
          taskDescription = `Create a ${contentType.name.toLowerCase()} about "${topic}". ${contentType.description}. Use formal language and proper academic structure.`;
          break;
        case 'report':
          taskDescription = `Generate a ${contentType.name.toLowerCase()} about "${topic}". ${contentType.description}. Include proper citations to video sources.`;
          break;
      }
    } else {
      taskDescription = `Create a comprehensive report on "${topic}" based on the video content above.`;
    }
    
    // Build personalization context if provided
    let personalizationContext = '';
    if (personalization?.identity || personalization?.writingStyle) {
      personalizationContext = '\n\nPersonalization Context:';
      if (personalization.identity) {
        personalizationContext += `\nAbout the Author: ${personalization.identity}`;
      }
      if (personalization.writingStyle) {
        personalizationContext += `\nPreferred Writing Style: ${personalization.writingStyle}`;
      }
      personalizationContext += '\n\nIMPORTANT: You MUST adapt the entire content to match this context and style. This is a critical requirement.';
    }
    
    const prompt = `You are an expert at synthesizing information from multiple video sources to create comprehensive educational content.

Topic: "${topic}"${personalizationContext}

Video Sources:
${videosWithTranscripts
  .map(
    (v, i) => `
${i + 1}. "${v.title}" by ${v.channelName}
   Duration: ${v.duration}
   URL: ${v.url}
   ${v.hasTranscript ? `Transcript:\n${v.transcript.substring(0, 10000)}` : 'No transcript available'}
`
  )
  .join('\n---\n')}

Task: ${taskDescription}

${!contentType || contentType.category === 'report' || contentType.category === 'academic' ? `
Your content should include:
1. **Executive Summary**: Brief overview of key findings (2-3 paragraphs)
2. **Key Concepts**: Main topics and ideas covered across all videos
3. **Detailed Insights**: In-depth exploration of important points from each video
4. **Synthesis**: How the videos complement each other, contradictions, and overall picture
5. **Practical Takeaways**: Actionable insights and recommendations
6. **Resources**: Reference to specific videos for different aspects
` : ''}

Format the output as well-structured markdown with clear headings and sections.`;

    // Log the complete prompt with shortened transcripts for debugging
    console.log('\n' + '='.repeat(80));
    console.log('FINAL PROMPT SENT TO AI');
    console.log('='.repeat(80));
    console.log('\nModel:', modelId || 'default');
    console.log('Content Type:', contentType?.name || 'Generic');
    console.log('Has Custom Instructions:', !!customInstructions);
    console.log('Has Personalization:', !!personalizationContext);
    console.log('\n' + '-'.repeat(80));
    console.log('PROMPT STRUCTURE:');
    console.log('-'.repeat(80));
    
    // Create a shortened version for logging (first 500 chars of each transcript)
    const shortenedPrompt = prompt.replace(
      /Transcript:\n([\s\S]*?)(?=\n---\n|\n\nTask:)/g,
      (match, transcript) => {
        const shortened = transcript.substring(0, 500);
        return `Transcript:\n${shortened}... [TRUNCATED FOR DISPLAY - FULL TRANSCRIPT SENT TO AI]`;
      }
    );
    
    console.log(shortenedPrompt);
    console.log('\n' + '='.repeat(80));
    console.log('END OF PROMPT');
    console.log('='.repeat(80) + '\n');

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
            config: MODEL_CONFIGS.contentGeneration,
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
