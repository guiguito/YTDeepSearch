import { ai, getModel, MODEL_CONFIGS } from './config';
import { YouTubeVideo, VideoAnalysis, SmartSelectionResult, ChannelStats } from '@/types';

// Analyze videos and select the best ones
export async function analyzeAndSelectVideos(
  videos: YouTubeVideo[],
  topic: string,
  channelStats?: Map<string, ChannelStats>,
  maxSelection: number = 5
): Promise<SmartSelectionResult> {
  const model = getModel(undefined, true); // Force Flash for smart selection

  // Limit to top 20 videos to avoid overwhelming the AI with data
  const videosToAnalyze = videos.slice(0, 20);

  console.log('=== Smart Selection Debug Info ===');
  console.log('Total videos received:', videos.length);
  console.log('Videos to analyze:', videosToAnalyze.length);

  // Prepare video information for analysis - keep only high-value metadata
  const videosInfo = videosToAnalyze.map((video) => {
    const stats = channelStats?.get(video.channelId);
    return {
      id: video.id,
      title: video.title,
      description: video.description.substring(0, 300), // Concise but meaningful description
      channelName: video.channelName,
      viewCount: video.viewCount,
      duration: video.duration,
      channelSubscribers: stats?.subscriberCount || 0,
    };
  });

  const videoInfoJSON = JSON.stringify(videosInfo, null, 2);
  console.log('Video info JSON length:', videoInfoJSON.length, 'chars');
  console.log('Approximate input tokens:', Math.ceil(videoInfoJSON.length / 4));

  const prompt = `You are an expert at analyzing YouTube videos to find the best educational content on a specific topic.

Topic: "${topic}"

Available Videos:
${videoInfoJSON}

Task: Analyze these videos and select the top ${maxSelection} most valuable videos for learning about "${topic}".

Consider these factors:
1. Relevance to the topic (title and description)
2. Video popularity (view count relative to channel size)
3. Channel authority (subscriber count indicates expertise)
4. Content quality indicators (comprehensive vs superficial based on title/description)
5. Diversity of perspectives (don't select all from same channel)

For each video, provide:
- relevanceScore (0-100): How relevant is it to the topic
- qualityScore (0-100): Overall quality indicators
- reasoning: Concise explanation (1-2 sentences max) of your assessment
- isRecommended: Whether to include in the smart selection

IMPORTANT: Keep reasoning brief and to the point. Return ONLY a JSON array. Do not include any explanatory text before or after the JSON.

JSON structure:
[
  {
    "videoId": "string",
    "relevanceScore": number,
    "qualityScore": number,
    "reasoning": "string",
    "isRecommended": boolean
  }
]

Be selective and prioritize quality over quantity. Only recommend videos that are truly valuable for learning about the topic.`;

  console.log('Full prompt length:', prompt.length, 'chars');
  console.log('Approximate total input tokens:', Math.ceil(prompt.length / 4));
  console.log('Model:', model);
  console.log('Config:', MODEL_CONFIGS.smartSelection);

  try {
    console.log('Calling AI generate...');
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.smartSelection,
      output: {
        format: 'json',
      },
    });

    console.log('AI Smart Selection Response:', {
      hasText: !!response.text,
      textLength: response.text?.length || 0,
      textPreview: response.text?.substring(0, 200)
    });

    // Check if response text is empty or invalid
    if (!response.text || response.text.trim() === '') {
      console.warn('Empty response from AI for smart selection');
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
    let analyses;
    try {
      analyses = JSON.parse(jsonText) as VideoAnalysis[];
    } catch (parseError) {
      console.error('Failed to parse AI response:', response.text);
      console.error('Extracted JSON text:', jsonText);
      throw parseError;
    }

    // Validate the parsed result
    if (!Array.isArray(analyses) || analyses.length === 0) {
      console.warn('Invalid AI response format:', analyses);
      throw new Error('Invalid response format');
    }

    // Get recommended videos
    const selectedVideoIds = analyses
      .filter((a) => a.isRecommended)
      .sort((a, b) => {
        const scoreA = (a.relevanceScore + a.qualityScore) / 2;
        const scoreB = (b.relevanceScore + b.qualityScore) / 2;
        return scoreB - scoreA;
      })
      .slice(0, maxSelection)
      .map((a) => a.videoId);

    const selectedVideos = videosToAnalyze.filter((v) => selectedVideoIds.includes(v.id));

    return {
      selectedVideos,
      analyses,
    };
  } catch (error) {
    console.error('Error in smart video selection:', error);
    // Fallback: select top videos by view count from the analyzed subset
    const fallbackSelection = videosToAnalyze
      .sort((a, b) => b.viewCount - a.viewCount)
      .slice(0, maxSelection);

    return {
      selectedVideos: fallbackSelection,
      analyses: fallbackSelection.map((v) => ({
        videoId: v.id,
        relevanceScore: 50,
        qualityScore: 50,
        reasoning: 'Selected by view count (AI analysis failed)',
        isRecommended: true,
      })),
    };
  }
}
