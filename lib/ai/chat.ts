import { ai, getModel, MODEL_CONFIGS } from './config';
import { ChatRequest, ChatResponse, VideoTranscript } from '@/types';

// Chat with video content
export async function chatWithVideos(
  request: ChatRequest,
  transcripts: Map<string, VideoTranscript>
): Promise<ChatResponse> {
  const model = getModel();
  const { personalization } = request;

  // Prepare video context with transcripts
  const videoContext = request.context.videos.map((video) => {
    const transcript = transcripts.get(video.id);
    return {
      id: video.id,
      title: video.title,
      description: video.description,
      channelName: video.channelName,
      url: video.url,
      transcript: transcript?.transcript || 'No transcript available',
      hasTranscript: !!transcript,
    };
  });

  // Format conversation history
  const conversationHistory = request.history
    .slice(-5) // Keep last 5 messages for context
    .map((msg) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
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
    personalizationContext += '\nPlease adapt your responses to match this context and style.';
    
    console.log('=== CHAT PERSONALIZATION DETECTED ===');
    console.log('Identity:', personalization.identity);
    console.log('Writing Style:', personalization.writingStyle);
  } else {
    console.log('=== NO CHAT PERSONALIZATION ===');
    console.log('Personalization object:', personalization);
  }
  
  const prompt = `You are an AI assistant helping users understand and learn from YouTube videos on the topic: "${request.context.topic}".${personalizationContext}

Available Video Content:
${videoContext
  .map(
    (v, i) => `
${i + 1}. "${v.title}" by ${v.channelName}
   URL: ${v.url}
   ${v.hasTranscript ? `Content:\n${v.transcript.substring(0, 8000)}` : 'No transcript available'}
`
  )
  .join('\n---\n')}

${conversationHistory ? `Previous Conversation:\n${conversationHistory}\n` : ''}

User Question: ${request.message}

Instructions:
1. Answer the user's question based on the video content above
2. Be specific and cite which video(s) you're referencing
3. If the answer involves a specific part of a video, mention it
4. If the question can't be answered from the available videos, say so clearly
5. Be conversational and helpful
6. If relevant, suggest related topics the user might want to explore

Format your response naturally, but at the end add a special section with citations in JSON format:

---CITATIONS---
{
  "sources": [
    {
      "videoId": "id",
      "title": "title",
      "excerpt": "relevant quote or excerpt from that video"
    }
  }
}`;

  // Log the complete prompt for debugging
  console.log('\n=== CHAT PROMPT ===');
  console.log('Topic:', request.context.topic);
  console.log('Message:', request.message);
  console.log('Personalization Context:', personalizationContext || 'None');
  console.log('Full Prompt (first 500 chars):', prompt.substring(0, 500));
  console.log('=== END CHAT PROMPT ===\n');

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.chat,
    });

    const parts = response.text.split('---CITATIONS---');
    const messageContent = parts[0].trim();
    
    let sources;
    try {
      const citationData = JSON.parse(parts[1]?.trim() || '{}');
      sources = citationData.sources || [];
    } catch {
      sources = [];
    }

    return {
      message: messageContent,
      sources,
    };
  } catch (error) {
    console.error('Error in chat:', error);
    throw new Error('Failed to process chat message');
  }
}

// Generate initial chat suggestions
export async function generateChatSuggestions(topic: string): Promise<string[]> {
  const model = getModel();

  const prompt = `Generate 3 good opening questions someone might ask when exploring videos about "${topic}".

Return as a JSON array of strings:
["question 1", "question 2", "question 3"]

Make them specific, practical, and varied in scope.`;

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: { ...MODEL_CONFIGS.chat, maxOutputTokens: 500 },
      output: {
        format: 'json',
      },
    });

    return JSON.parse(response.text) as string[];
  } catch (error) {
    console.error('Error generating chat suggestions:', error);
    return [
      `What are the key concepts in ${topic}?`,
      `Can you summarize the main points from these videos?`,
      `What are some practical examples mentioned?`,
    ];
  }
}
