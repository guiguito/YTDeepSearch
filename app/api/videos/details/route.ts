import { NextRequest, NextResponse } from 'next/server';
import { YouTubeVideo } from '@/types';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'youtube');
  if (limited) return limited;

  try {
    const { videoIds } = await request.json();

    if (!videoIds || !Array.isArray(videoIds) || videoIds.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: { message: 'Video IDs array is required' },
        },
        { status: 400 }
      );
    }

    if (!YOUTUBE_API_KEY) {
      return NextResponse.json(
        {
          success: false,
          error: { message: 'YouTube API key not configured' },
        },
        { status: 500 }
      );
    }

    // YouTube API allows up to 50 video IDs per request
    const batchSize = 50;
    const allVideos: YouTubeVideo[] = [];

    for (let i = 0; i < videoIds.length; i += batchSize) {
      const batch = videoIds.slice(i, i + batchSize);
      const videoIdsParam = batch.join(',');

      const url = new URL('https://www.googleapis.com/youtube/v3/videos');
      url.searchParams.append('key', YOUTUBE_API_KEY);
      url.searchParams.append('id', videoIdsParam);
      url.searchParams.append('part', 'snippet,contentDetails,statistics');

      const response = await fetch(url.toString());
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || 'Failed to fetch video details');
      }

      const videos: YouTubeVideo[] = data.items.map((item: {
        id: string;
        snippet: {
          title: string;
          description: string;
          thumbnails: {
            high?: { url: string };
            default: { url: string };
          };
          channelTitle: string;
          channelId: string;
          publishedAt: string;
        };
        contentDetails: { duration: string };
        statistics: {
          viewCount?: string;
          likeCount?: string;
          commentCount?: string;
        };
      }) => ({
        id: item.id,
        title: item.snippet.title,
        description: item.snippet.description,
        thumbnail: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.default.url,
        channelName: item.snippet.channelTitle,
        channelId: item.snippet.channelId,
        duration: parseDuration(item.contentDetails.duration),
        viewCount: parseInt(item.statistics.viewCount || '0'),
        likeCount: parseInt(item.statistics.likeCount || '0'),
        commentCount: parseInt(item.statistics.commentCount || '0'),
        publishedAt: item.snippet.publishedAt,
        url: `https://www.youtube.com/watch?v=${item.id}`,
      }));

      allVideos.push(...videos);
    }

    return NextResponse.json({
      success: true,
      data: allVideos,
    });
  } catch (error) {
    console.error('Video details fetch error:', error);
    return NextResponse.json(
      {
        success: false,
        error: {
          message: error instanceof Error ? error.message : 'Failed to fetch video details',
        },
      },
      { status: 500 }
    );
  }
}

// Helper function to parse ISO 8601 duration (PT1H2M10S) to readable format (1:02:10)
function parseDuration(isoDuration: string): string {
  const match = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return '0:00';

  const hours = parseInt(match[1] || '0');
  const minutes = parseInt(match[2] || '0');
  const seconds = parseInt(match[3] || '0');

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
