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

Evaluation Criteria:

1. **Topic Relevance (0-100)**:
   - Title directly addresses the topic: +30-50 points
   - Description provides detailed coverage: +20-30 points
   - Keyword alignment with search intent: +20 points

2. **Content Quality (0-100)**:
   - Channel authority (subscribers > 100K): +25 points
   - Strong engagement ratio (views/subscriber ratio > 0.05): +20 points
   - Comprehensive content indicators in title/description: +20 points
   - Appropriate video length for topic depth: +15 points
   - Recent upload (recency matters for tech/evolving topics): +10 points
   - Professional presentation indicators: +10 points

3. **Selection Strategy**:
   - Prioritize diversity: Max 2 videos from the same channel
   - Balance beginner and advanced content when possible
   - Prefer videos with clear learning outcomes
   - Consider complementary perspectives

For each video, provide:
- **videoId**: The video's ID
- **relevanceScore** (0-100): How directly it addresses the topic
- **qualityScore** (0-100): Overall production and content quality
- **reasoning**: Clear, user-friendly explanation in 1-2 sentences. Focus on VALUE to the learner (e.g., "Comprehensive tutorial covering X, Y, and Z" or "Well-explained basics from authoritative channel")
- **isRecommended**: true for top selections only

IMPORTANT:
- Keep reasoning concise but INFORMATIVE for users
- Only recommend videos scoring 70+ in BOTH relevance AND quality
- Be highly selective - only recommend videos that provide exceptional learning value

Return a valid JSON array with this exact structure:
[
  {
    "videoId": "string",
    "relevanceScore": number,
    "qualityScore": number,
    "reasoning": "string",
    "isRecommended": boolean
  }
]

Do not include any markdown, code blocks, or explanatory text - ONLY the JSON array.`;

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
      // Remove strict JSON format requirement - let AI respond more freely
    });

    console.log('AI Smart Selection Response:', {
      hasText: !!response.text,
      textLength: response.text?.length || 0,
      textPreview: response.text?.substring(0, 200),
      fullResponse: response.text // Log full response for debugging
    });

    // Check if response text is empty or invalid
    if (!response.text || response.text.trim() === '') {
      console.error('Empty response from AI for smart selection');
      console.error('Full AI response object:', JSON.stringify(response, null, 2));
      throw new Error('Empty AI response - check API key and quota');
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
