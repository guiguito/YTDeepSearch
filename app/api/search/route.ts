import { NextRequest, NextResponse } from 'next/server';
import { searchVideos } from '@/lib/services/youtube';
import { ApiResponse, YouTubeSearchResult } from '@/types';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'youtube');
  if (limited) return limited;

  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');
    const maxResults = parseInt(searchParams.get('maxResults') || '10');
    const pageToken = searchParams.get('pageToken') || undefined;

    if (!query) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Search query is required', code: 'MISSING_QUERY' },
        },
        { status: 400 }
      );
    }

    const result = await searchVideos(query, maxResults, pageToken);

    return NextResponse.json<ApiResponse<YouTubeSearchResult>>({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Search API error:', error);
    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: { message: 'Failed to search videos', code: 'SEARCH_ERROR' },
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'youtube');
  if (limited) return limited;

  try {
    const body = await request.json();
    const { query, pageToken } = body as {
      query: string;
      pageToken?: string;
    };
    const maxResults = 10;

    if (!query) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Search query is required', code: 'MISSING_QUERY' },
        },
        { status: 400 }
      );
    }

    const result = await searchVideos(query, maxResults, pageToken);

    return NextResponse.json<ApiResponse<YouTubeSearchResult>>({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Search API error:', error);
    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: { message: 'Failed to search videos', code: 'SEARCH_ERROR' },
      },
      { status: 500 }
    );
  }
}
