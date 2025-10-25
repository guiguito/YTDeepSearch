import { Innertube } from 'youtubei.js';
import { transcriptDb } from '@/lib/firebase/firestore';
import { VideoTranscript, TranscriptSegment, YouTubeVideo } from '@/types';

// Fetch transcript with caching
export async function getTranscript(
  videoId: string,
  video?: YouTubeVideo
): Promise<VideoTranscript | null> {
  try {
    // Check cache first
    const cached = await transcriptDb.get(videoId);
    if (cached) {
      console.log(`Transcript cache hit for video ${videoId}`);
      return {
        videoId: cached.video_id,
        transcript: cached.transcript,
        segments: JSON.parse(cached.transcript) as TranscriptSegment[],
        language: cached.language,
        fetchedAt: new Date(cached.fetched_at),
      };
    }

    // Fetch from YouTube using youtubei.js (more reliable)
    console.log(`Fetching transcript for video ${videoId}`);
    
    const youtube = await Innertube.create();
    
    // Suppress parser warnings for metadata changes
    const originalWarn = console.warn;
    const originalError = console.error;
    console.warn = () => {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    console.error = (msg: any, ...args: any[]) => {
      if (typeof msg === 'string' && msg.includes('[YOUTUBEJS][Parser]')) return;
      originalError(msg, ...args);
    };
    
    const info = await youtube.getInfo(videoId);
    
    console.warn = originalWarn;
    console.error = originalError;
    
    const transcriptData = await info.getTranscript();
    
    if (!transcriptData || !transcriptData.transcript) {
      console.log(`No transcript data returned for video ${videoId}`);
      return null;
    }

    const content = transcriptData.transcript.content;
    if (!content || !content.body) {
      console.log(`No transcript content for video ${videoId}`);
      return null;
    }

    // Transform to our format
    const segments: TranscriptSegment[] = [];
    
    // Extract text segments from the transcript
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const initialSegments = content.body.initial_segments as any[];
    
    for (const item of initialSegments) {
      if (item.snippet && item.snippet.runs) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const text = item.snippet.runs.map((run: any) => run.text).join('');
        const startMs = Number(item.start_ms) || 0;
        const endMs = Number(item.end_ms) || 0;
        
        segments.push({
          text: text.trim(),
          start: startMs / 1000,
          duration: endMs > startMs ? (endMs - startMs) / 1000 : 0,
        });
      }
    }

    // Combine all text
    const fullTranscript = segments.map((s) => s.text).join(' ');

    // Cache the transcript
    await transcriptDb.upsert({
      video_id: videoId,
      transcript: JSON.stringify(segments),
      title: video?.title || '',
      description: video?.description || '',
      channel_name: video?.channelName || '',
      duration: video?.duration || '',
      fetched_at: Date.now(),
      language: 'en', // youtube-transcript doesn't provide language info easily
    });

    return {
      videoId,
      transcript: fullTranscript,
      segments,
      language: 'en',
      fetchedAt: new Date(),
    };
  } catch (error) {
    console.error(`Error fetching transcript for video ${videoId}:`, error);
    return null;
  }
}

// Fetch multiple transcripts
export async function getMultipleTranscripts(
  videos: YouTubeVideo[]
): Promise<Map<string, VideoTranscript>> {
  const transcripts = new Map<string, VideoTranscript>();

  // Fetch transcripts in parallel with error handling
  const promises = videos.map(async (video) => {
    try {
      const transcript = await getTranscript(video.id, video);
      if (transcript) {
        transcripts.set(video.id, transcript);
        console.log(`✓ Transcript fetched for: ${video.title}`);
      } else {
        console.log(`✗ No transcript available for: ${video.title}`);
      }
    } catch (error) {
      console.error(`✗ Error fetching transcript for ${video.title}:`, error);
    }
  });

  await Promise.allSettled(promises); // Use allSettled to not fail if some transcripts fail

  console.log(`Fetched ${transcripts.size} out of ${videos.length} transcripts`);
  return transcripts;
}

// Get cached transcripts only (no fetching)
export async function getCachedTranscripts(videoIds: string[]): Promise<Map<string, VideoTranscript>> {
  const transcripts = new Map<string, VideoTranscript>();
  const cached = await transcriptDb.getMany(videoIds);

  cached.forEach((item) => {
    transcripts.set(item.video_id, {
      videoId: item.video_id,
      transcript: item.transcript,
      segments: JSON.parse(item.transcript) as TranscriptSegment[],
      language: item.language,
      fetchedAt: new Date(item.fetched_at),
    });
  });

  return transcripts;
}

// Check if transcript is available for a video
export async function hasTranscript(videoId: string): Promise<boolean> {
  try {
    // Check cache first
    const cached = await transcriptDb.get(videoId);
    if (cached) return true;

    // Try to fetch using youtubei.js
    const youtube = await Innertube.create();
    const info = await youtube.getInfo(videoId);
    const transcriptData = await info.getTranscript();
    return !!transcriptData?.transcript;
  } catch {
    return false;
  }
}

// Format transcript with timestamps for display
export function formatTranscriptWithTimestamps(
  segments: TranscriptSegment[]
): string {
  return segments
    .map((segment) => {
      const minutes = Math.floor(segment.start / 60);
      const seconds = Math.floor(segment.start % 60);
      const timestamp = `${minutes}:${seconds.toString().padStart(2, '0')}`;
      return `[${timestamp}] ${segment.text}`;
    })
    .join('\n');
}

// Search for specific text in transcript
export function searchInTranscript(
  transcript: VideoTranscript,
  query: string
): { segment: TranscriptSegment; index: number }[] {
  const results: { segment: TranscriptSegment; index: number }[] = [];
  const lowerQuery = query.toLowerCase();

  transcript.segments.forEach((segment, index) => {
    if (segment.text.toLowerCase().includes(lowerQuery)) {
      results.push({ segment, index });
    }
  });

  return results;
}
