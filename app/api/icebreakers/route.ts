import { NextRequest, NextResponse } from 'next/server';
import { generateIcebreakers, Icebreaker } from '@/lib/ai/icebreakers';
import { ApiResponse, SelectedVideo } from '@/types';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'ai-light');
  if (limited) return limited;

  try {
    const body = await request.json();
    const { topic, videos } = body as {
      topic: string;
      videos: SelectedVideo[];
    };

    if (!topic || !videos || videos.length === 0) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Topic and videos are required', code: 'MISSING_PARAMS' },
        },
        { status: 400 }
      );
    }

    const icebreakers = await generateIcebreakers(topic, videos);

    return NextResponse.json<ApiResponse<Icebreaker[]>>({
      success: true,
      data: icebreakers,
    });
  } catch (error) {
    console.error('Icebreakers API error:', error);
    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: { message: 'Failed to generate icebreakers', code: 'GENERATION_ERROR' },
      },
      { status: 500 }
    );
  }
}