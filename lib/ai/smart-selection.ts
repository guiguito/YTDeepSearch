import { ai, getModel, MODEL_CONFIGS } from './config';
import { YouTubeVideo, VideoAnalysis, SmartSelectionResult, ChannelStats } from '@/types';

// Analyze videos and select the best ones
// Pulls every complete {...} object out of a possibly-truncated JSON array.
function salvageAnalyses(jsonText: string): VideoAnalysis[] {
  const out: VideoAnalysis[] = [];
  for (const match of jsonText.matchAll(/\{[^{}]*\}/g)) {
    try {
      const obj = JSON.parse(match[0]);
      if (typeof obj?.videoId === 'string' && typeof obj?.relevanceScore === 'number') {
        out.push(obj as VideoAnalysis);
      }
    } catch {
      // Incomplete trailing object - skip it.
    }
  }
  return out;
}

export async function analyzeAndSelectVideos(
  videos: YouTubeVideo[],
  topic: string,
  channelStats?: Map<string, ChannelStats>,
  maxSelection: number = 5
): Promise<SmartSelectionResult> {
  const model = getModel(undefined, true); // Force Flash for smart selection

  // Limit to top 20 videos to avoid overwhelming the AI with data
  const videosToAnalyze = videos.slice(0, 20);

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

  const prompt = `You select the most useful YouTube videos for learning a topic, using only title, description, channel and stats.

Topic: "${topic}"
Recommend up to ${maxSelection} videos.

Videos (JSON):
${videoInfoJSON}

Score EVERY video on two independent 0-100 scales.

relevanceScore — does this video teach THIS topic?
- 90+: title and description are squarely about the topic.
- 70: covers the topic as a major part, or a closely related angle.
- <40: tangential, a different sub-field, or the topic is only mentioned.

qualityScore — is this likely a well-made teaching video?
- Positive: clear descriptive title, structured description (chapters, outline), channel known for teaching, healthy views for its subscriber size, duration suited to the depth (roughly 8-60 min for most topics; longer only for full courses).
- Negative: clickbait or ALL-CAPS titles, shorts/clips/compilations/reactions, vague or empty description, obvious spam.
- Recency: small bonus for fast-moving topics (software, AI, finance). Ignore for timeless skills.
- Big channels are not automatically better. Judge only from the data given; never invent production details.

isRecommended: true for the best ${maxSelection} that score 70+ on both scales. If fewer qualify, still mark the top ${maxSelection}. Prefer at most 2 per channel and a mix of intro and deeper coverage.

reasoning: one sentence for the learner, in the topic's language, naming what the video covers ("Walks through X, Y and Z with a live demo"). Do not mention the scores.

Output: a JSON array with one object per input video:
[ { "videoId": string, "relevanceScore": number, "qualityScore": number, "reasoning": string, "isRecommended": boolean } ]`;

  try {
    const response = await ai.generate({
      model,
      prompt,
      config: MODEL_CONFIGS.smartSelection,
      output: {
        format: 'json',
      },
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
    } catch {
      // A long batch can get cut off mid-object. Salvage the complete entries
      // rather than discarding a good partial result and falling all the way
      // back to view-count ordering.
      analyses = salvageAnalyses(jsonText);
      if (analyses.length === 0) {
        console.error('Failed to parse AI response:', response.text);
        throw new Error('Could not parse any analyses from AI response');
      }
      console.warn(`AI response was truncated; salvaged ${analyses.length} complete analyses`);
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
