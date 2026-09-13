import { NextRequest, NextResponse } from 'next/server';
import { analyzeAndSelectVideos } from '@/lib/ai/smart-selection';
import { getMultipleChannelStats } from '@/lib/services/youtube';
import { ApiResponse, SmartSelectionResult, YouTubeVideo } from '@/types';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'ai-heavy');
  if (limited) return limited;

  try {
    const body = await request.json();
    const { videos, topic, maxSelection } = body as {
      videos: YouTubeVideo[];
      topic: string;
      maxSelection?: number;
    };

    if (!videos || !Array.isArray(videos) || videos.length === 0) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Videos array is required', code: 'MISSING_VIDEOS' },
        },
        { status: 400 }
      );
    }

    if (!topic) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Topic is required', code: 'MISSING_TOPIC' },
        },
        { status: 400 }
      );
    }

    // Get channel statistics for better analysis
    const channelIds = [...new Set(videos.map((v) => v.channelId))];
    const channelStats = await getMultipleChannelStats(channelIds);

    // Perform smart selection
    const result = await analyzeAndSelectVideos(videos, topic, channelStats, maxSelection);

    return NextResponse.json<ApiResponse<SmartSelectionResult>>({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Smart selection API error:', error);
    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: { message: 'Failed to analyze videos', code: 'ANALYSIS_ERROR' },
      },
      { status: 500 }
    );
  }
}
