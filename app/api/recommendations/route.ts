import { NextRequest, NextResponse } from 'next/server';
import { generateSearchRecommendations } from '@/lib/ai/recommendations';
import { ApiResponse, SearchRecommendation } from '@/types';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'ai-light');
  if (limited) return limited;

  try {
    const body = await request.json();
    const { topic, count } = body as {
      topic: string;
      count?: number;
    };

    if (!topic) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Topic is required', code: 'MISSING_TOPIC' },
        },
        { status: 400 }
      );
    }

    const recommendations = await generateSearchRecommendations(topic, count);

    return NextResponse.json<ApiResponse<SearchRecommendation[]>>({
      success: true,
      data: recommendations,
    });
  } catch (error) {
    console.error('Recommendations API error:', error);
    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: { message: 'Failed to generate recommendations', code: 'RECOMMENDATION_ERROR' },
      },
      { status: 500 }
    );
  }
}
