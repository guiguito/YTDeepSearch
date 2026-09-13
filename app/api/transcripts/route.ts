import { NextRequest, NextResponse } from 'next/server';
import { getMultipleTranscripts } from '@/lib/services/transcript';
import { ApiResponse, YouTubeVideo, VideoTranscript } from '@/types';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'youtube');
  if (limited) return limited;

  try {
    const body = await request.json();
    const { videos } = body as {
      videos: YouTubeVideo[];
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

    const transcripts = await getMultipleTranscripts(videos);

    // Convert Map to object for JSON serialization
    const transcriptObj: Record<string, VideoTranscript> = {};
    transcripts.forEach((transcript, videoId) => {
      transcriptObj[videoId] = transcript;
    });

    return NextResponse.json<ApiResponse<Record<string, VideoTranscript>>>({
      success: true,
      data: transcriptObj,
    });
  } catch (error) {
    console.error('Transcripts API error:', error);
    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: { message: 'Failed to fetch transcripts', code: 'TRANSCRIPT_ERROR' },
      },
      { status: 500 }
    );
  }
}
