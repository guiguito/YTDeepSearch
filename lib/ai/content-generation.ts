import { ai, getModel, MODEL_CONFIGS } from './config';
import { ContentGenerationRequest, ContentGenerationResponse, VideoTranscript } from '@/types';
import { getContentTypeById } from './contentTypes';
import { ModelId } from '@/lib/context/AppContext';

// Generate comprehensive content from selected videos
export async function generateContent(
  request: ContentGenerationRequest,
  transcripts: Map<string, VideoTranscript>,
  contentTypeId?: string,
  modelId?: ModelId
): Promise<ContentGenerationResponse> {
  const model = getModel(modelId);
  const { personalization } = request;

  // Prepare video information with transcripts
  const videosWithTranscripts = request.videos.map((video) => {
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
  
  if (contentType) {
    switch (contentType.category) {
      case 'social':
        taskDescription = `Create a ${contentType.name.toLowerCase()} about "${request.topic}". ${contentType.description}. Make it engaging, concise, and optimized for ${contentType.name.split('/')[0]} platform.`;
        break;
      case 'article':
        taskDescription = `Write a ${contentType.name.toLowerCase()} about "${request.topic}". ${contentType.description}. Make it informative, well-structured, and engaging for readers.`;
        break;
      case 'academic':
        taskDescription = `Create a ${contentType.name.toLowerCase()} about "${request.topic}". ${contentType.description}. Use formal language and proper academic structure.`;
        break;
      case 'report':
        taskDescription = `Generate a ${contentType.name.toLowerCase()} about "${request.topic}". ${contentType.description}. Include proper citations to video sources.`;
        break;
    }
  } else {
    taskDescription = `Create a comprehensive report on "${request.topic}" based on the video content above.`;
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
    personalizationContext += '\nPlease adapt the content to match this context and style.';
    
    console.log('=== PERSONALIZATION DETECTED ===');
    console.log('Identity:', personalization.identity);
    console.log('Writing Style:', personalization.writingStyle);
  } else {
    console.log('=== NO PERSONALIZATION ===');
    console.log('Personalization object:', personalization);
  }
  
  const prompt = `You are an expert at synthesizing information from multiple video sources to create comprehensive educational content.

Topic: "${request.topic}"${personalizationContext}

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

Format the output as well-structured markdown with clear headings and sections.

At the end, also provide a JSON object with this structure:
{
  "summary": "brief one-paragraph summary",
  "keyTopics": ["topic1", "topic2", ...],
  "sources": [
    {
      "videoId": "id",
      "title": "title",
      "relevantSections": ["section description"]
    }
  ]
}

Separate the markdown content and JSON with a line containing only "---JSON---"`;

  // Log the complete prompt for debugging
  console.log('\n=== CONTENT GENERATION PROMPT ===');
  console.log('Topic:', request.topic);
  console.log('Personalization Context:', personalizationContext || 'None');
  console.log('Full Prompt (first 500 chars):', prompt.substring(0, 500));
  console.log('=== END PROMPT ===\n');

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.contentGeneration,
    });

    const parts = response.text.split('---JSON---');
    const markdownContent = parts[0].trim();
    
    let metadata;
    try {
      metadata = JSON.parse(parts[1]?.trim() || '{}');
    } catch {
      // Fallback metadata if parsing fails
      metadata = {
        summary: 'Content generated from selected videos',
        keyTopics: request.videos.map((v) => v.title),
        sources: request.videos.map((v) => ({
          videoId: v.id,
          title: v.title,
          relevantSections: ['Full video content'],
        })),
      };
    }

    return {
      content: markdownContent,
      summary: metadata.summary,
      keyTopics: metadata.keyTopics || [],
      sources: metadata.sources || [],
    };
  } catch (error) {
    console.error('Error generating content:', error);
    throw new Error('Failed to generate content');
  }
}
