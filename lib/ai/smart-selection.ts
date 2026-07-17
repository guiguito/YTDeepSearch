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
      publishedAt: video.publishedAt,
      channelSubscribers: stats?.subscriberCount || 0,
    };
  });

  const videoInfoJSON = JSON.stringify(videosInfo, null, 2);
  console.log('Video info JSON length:', videoInfoJSON.length, 'chars');
  console.log('Approximate input tokens:', Math.ceil(videoInfoJSON.length / 4));

  const prompt = `You are an expert at analyzing YouTube videos to find the best educational content on a specific topic.

Topic: "${topic}"

Available Videos (JSON):
${videoInfoJSON}

Task: Analyze these videos and select the top ${maxSelection} most valuable videos for learning about "${topic}".

Evaluation Criteria:

1. **Topic Relevance (0-100)**:
   - Title directly addresses the topic: +30-50 points
   - Description provides detailed coverage: +20-30 points
   - Keyword alignment with search intent: +20 points

2. **Content Quality (0-100)**:
   - Channel authority: higher subscriber count is a plus, but do NOT automatically prefer big channels over smaller ones with highly relevant, well-explained content.
   - Engagement proxy: higher views per subscriber ratio is better.
   - Comprehensive content indicators in title/description.
   - Appropriate video length for the topic depth.
   - Recency: when a video is more recent, give a small bonus only for fast-changing topics (e.g., tech, AI). For timeless skills, recency matters less.
   - Professional presentation indicators inferred ONLY from title/description (clarity, structure, non-clickbait). Do not invent details about production quality.

3. **Selection Strategy**:
   - Prioritize diversity: at most 2 recommended videos from the same channel.
   - Balance beginner and advanced content when possible.
   - Prefer videos with clear learning outcomes.
   - Consider complementary perspectives.

For each video, provide:
- **videoId**: The video's ID
- **relevanceScore** (0-100): How directly it addresses the topic
- **qualityScore** (0-100): Overall production and content quality
- **reasoning**: Clear, user-friendly explanation in 1-2 sentences. Focus on VALUE to the learner (e.g., "Comprehensive tutorial covering X, Y, and Z" or "Well-explained basics from authoritative channel")
- **isRecommended**: true for videos you recommend to the user

IMPORTANT:
- Keep reasoning concise but INFORMATIVE for users.
- As a rule of thumb, recommend videos scoring 70+ in BOTH relevance AND quality.
- If no videos reach that level, still choose the best ${maxSelection} videos available and mark them as isRecommended: true.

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

Example output (for 2 videos):
[
  {
    "videoId": "abc123",
    "relevanceScore": 85,
    "qualityScore": 88,
    "reasoning": "Comprehensive tutorial from a reputable channel, covering all core concepts step by step.",
    "isRecommended": true
  },
  {
    "videoId": "xyz789",
    "relevanceScore": 78,
    "qualityScore": 82,
    "reasoning": "Clear, practical walkthrough with real-world examples that complement the first video.",
    "isRecommended": true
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
      output: {
        format: 'json',
      },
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

    // Build lookup map from videoId to video info
    const videoById = new Map<string, YouTubeVideo>(
      videosToAnalyze.map((video) => [video.id, video])
    );

    // Start from analyses that are marked recommended
    let candidateAnalyses = analyses.filter((analysis) => analysis.isRecommended);

    // If none are recommended, fall back to best-scoring videos
    if (candidateAnalyses.length === 0) {
      console.warn('No videos marked as recommended by AI, falling back to best scores');
      candidateAnalyses = [...analyses].sort((a, b) => {
        const scoreA = (a.relevanceScore + a.qualityScore) / 2;
        const scoreB = (b.relevanceScore + b.qualityScore) / 2;
        return scoreB - scoreA;
      });

      // Mark the top candidates as recommended so UI can reflect this
      candidateAnalyses.slice(0, maxSelection).forEach((analysis) => {
        analysis.isRecommended = true;
      });
    }

    // Enforce diversity: at most 2 recommended videos per channel
    const channelCounts = new Map<string, number>();
    const finalAnalyses: VideoAnalysis[] = [];

    const sortedCandidates = [...candidateAnalyses].sort((a, b) => {
      const scoreA = (a.relevanceScore + a.qualityScore) / 2;
      const scoreB = (b.relevanceScore + b.qualityScore) / 2;
      return scoreB - scoreA;
    });

    for (const analysis of sortedCandidates) {
      const video = videoById.get(analysis.videoId);
      if (!video) {
        continue;
      }

      const channelId = video.channelId;
      const currentCount = channelCounts.get(channelId) ?? 0;

      if (currentCount >= 2) {
        // Respect the diversity rule by not recommending more than 2 videos per channel
        analysis.isRecommended = false;
        continue;
      }

      channelCounts.set(channelId, currentCount + 1);
      analysis.isRecommended = true;
      finalAnalyses.push(analysis);

      if (finalAnalyses.length >= maxSelection) {
        break;
      }
    }

    const selectedVideoIds = new Set(finalAnalyses.map((analysis) => analysis.videoId));
    const selectedVideos = videosToAnalyze.filter((video) => selectedVideoIds.has(video.id));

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
