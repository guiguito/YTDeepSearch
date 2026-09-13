import { NextRequest, NextResponse } from 'next/server';
import { YouTubeVideo } from '@/types';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

// Extract video ID from various YouTube URL formats
function extractVideoId(input: string): string | null {
  // If it's already just an ID (11 characters, alphanumeric)
  if (/^[a-zA-Z0-9_-]{11}$/.test(input.trim())) {
    return input.trim();
  }

  // Remove whitespace
  const url = input.trim();

  // Try different URL patterns
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/watch\?.*v=([a-zA-Z0-9_-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      return match[1];
    }
  }

  return null;
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'youtube');
  if (limited) return limited;

  try {
    const { input } = await request.json();

    if (!input || typeof input !== 'string') {
      return NextResponse.json(
        { success: false, error: { message: 'Video URL or ID is required' } },
        { status: 400 }
      );
    }

    // Extract video ID
    const videoId = extractVideoId(input);
    
    if (!videoId) {
      return NextResponse.json(
        { success: false, error: { message: 'Invalid YouTube URL or video ID' } },
        { status: 400 }
      );
    }

    // Fetch video details from YouTube API
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: { message: 'YouTube API key not configured' } },
        { status: 500 }
      );
    }

    const url = new URL('https://www.googleapis.com/youtube/v3/videos');
    url.searchParams.append('part', 'snippet,contentDetails,statistics');
    url.searchParams.append('id', videoId);
    url.searchParams.append('key', apiKey);

    const response = await fetch(url.toString());
    const data = await response.json();

    if (!data.items || data.items.length === 0) {
      return NextResponse.json(
        { success: false, error: { message: 'Video not found' } },
        { status: 404 }
      );
    }

    const item = data.items[0];
    const snippet = item.snippet;
    const contentDetails = item.contentDetails;
    const statistics = item.statistics;

    // Parse duration (ISO 8601 format like "PT15M51S")
    const duration = contentDetails.duration;
    const durationMatch = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    const hours = durationMatch?.[1] || '0';
    const minutes = durationMatch?.[2] || '0';
    const seconds = durationMatch?.[3] || '0';
    const formattedDuration = hours !== '0' 
      ? `${hours}:${minutes.padStart(2, '0')}:${seconds.padStart(2, '0')}`
      : `${minutes}:${seconds.padStart(2, '0')}`;

    const video: YouTubeVideo = {
      id: item.id,
      title: snippet.title,
      description: snippet.description,
      thumbnail: snippet.thumbnails.high?.url || snippet.thumbnails.default?.url,
      channelName: snippet.channelTitle,
      channelId: snippet.channelId,
      duration: formattedDuration,
      viewCount: parseInt(statistics.viewCount || '0'),
      likeCount: parseInt(statistics.likeCount || '0'),
      commentCount: parseInt(statistics.commentCount || '0'),
      publishedAt: snippet.publishedAt,
      url: `https://www.youtube.com/watch?v=${item.id}`,
    };

    return NextResponse.json({
      success: true,
      data: video,
    });
  } catch (error) {
    console.error('Error fetching video info:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: { message: error instanceof Error ? error.message : 'Failed to fetch video information' } 
      },
      { status: 500 }
    );
  }
}
