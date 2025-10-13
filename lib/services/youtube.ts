import { google } from 'googleapis';
import { YouTubeVideo, YouTubeSearchResult, ChannelStats } from '@/types';

const youtube = google.youtube({
  version: 'v3',
  auth: process.env.YOUTUBE_API_KEY,
});

// Helper function to parse ISO 8601 duration to human-readable format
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

// Search for videos
export async function searchVideos(
  query: string,
  maxResults: number = 10,
  pageToken?: string
): Promise<YouTubeSearchResult> {
  try {
    const response = await youtube.search.list({
      part: ['snippet'],
      q: query,
      type: ['video'],
      maxResults,
      pageToken,
      relevanceLanguage: 'en',
      safeSearch: 'none',
      videoCaption: 'any',
    });

    const videoIds = response.data.items
      ?.map((item) => item.id?.videoId)
      .filter((id): id is string => !!id) || [];

    // Get detailed video information
    const videos = await getVideoDetails(videoIds);

    return {
      videos,
      nextPageToken: response.data.nextPageToken || undefined,
      prevPageToken: response.data.prevPageToken || undefined,
      totalResults: response.data.pageInfo?.totalResults || 0,
    };
  } catch (error) {
    console.error('Error searching videos:', error);
    throw new Error('Failed to search videos');
  }
}

// Get detailed information for multiple videos
export async function getVideoDetails(videoIds: string[]): Promise<YouTubeVideo[]> {
  if (videoIds.length === 0) return [];

  try {
    const response = await youtube.videos.list({
      part: ['snippet', 'contentDetails', 'statistics'],
      id: videoIds,
    });

    const videos: YouTubeVideo[] = response.data.items?.map((item) => {
      const snippet = item.snippet!;
      const statistics = item.statistics!;
      const contentDetails = item.contentDetails!;

      return {
        id: item.id!,
        title: snippet.title!,
        description: snippet.description || '',
        thumbnail: snippet.thumbnails?.high?.url || snippet.thumbnails?.default?.url || '',
        channelName: snippet.channelTitle!,
        channelId: snippet.channelId!,
        duration: parseDuration(contentDetails.duration!),
        viewCount: parseInt(statistics.viewCount || '0'),
        likeCount: parseInt(statistics.likeCount || '0'),
        commentCount: parseInt(statistics.commentCount || '0'),
        publishedAt: snippet.publishedAt!,
        url: `https://www.youtube.com/watch?v=${item.id}`,
      };
    }) || [];

    return videos;
  } catch (error) {
    console.error('Error getting video details:', error);
    throw new Error('Failed to get video details');
  }
}

// Get single video details by ID
export async function getVideoById(videoId: string): Promise<YouTubeVideo | null> {
  const videos = await getVideoDetails([videoId]);
  return videos[0] || null;
}

// Extract video ID from YouTube URL
export function extractVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/,
    /youtube\.com\/embed\/([^&\n?#]+)/,
    /youtube\.com\/v\/([^&\n?#]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }

  // If it's just the ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(url)) {
    return url;
  }

  return null;
}

// Get channel statistics
export async function getChannelStats(channelId: string): Promise<ChannelStats | null> {
  try {
    const response = await youtube.channels.list({
      part: ['statistics'],
      id: [channelId],
    });

    const channel = response.data.items?.[0];
    if (!channel || !channel.statistics) return null;

    return {
      subscriberCount: parseInt(channel.statistics.subscriberCount || '0'),
      videoCount: parseInt(channel.statistics.videoCount || '0'),
      viewCount: parseInt(channel.statistics.viewCount || '0'),
    };
  } catch (error) {
    console.error('Error getting channel stats:', error);
    return null;
  }
}

// Get multiple channel statistics
export async function getMultipleChannelStats(
  channelIds: string[]
): Promise<Map<string, ChannelStats>> {
  if (channelIds.length === 0) return new Map();

  try {
    const response = await youtube.channels.list({
      part: ['statistics'],
      id: channelIds,
    });

    const statsMap = new Map<string, ChannelStats>();

    response.data.items?.forEach((channel) => {
      if (channel.id && channel.statistics) {
        statsMap.set(channel.id, {
          subscriberCount: parseInt(channel.statistics.subscriberCount || '0'),
          videoCount: parseInt(channel.statistics.videoCount || '0'),
          viewCount: parseInt(channel.statistics.viewCount || '0'),
        });
      }
    });

    return statsMap;
  } catch (error) {
    console.error('Error getting multiple channel stats:', error);
    return new Map();
  }
}
