import { YoutubeTranscript } from 'youtube-transcript';
import { Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase/admin';
import { VideoTranscript, TranscriptSegment, YouTubeVideo } from '@/types';

const TRANSCRIPTS_COLLECTION = 'transcripts';
const TRANSCRIPT_LANGUAGE = 'en';

// Caption text arrives HTML-escaped (&amp;#39; etc). Left raw it reaches the
// model as literal entity codes and wastes tokens.
function decodeEntities(text: string): string {
  return text
    .replace(/&amp;#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;quot;/g, '"')
    .replace(/&quot;/g, '"')
    .replace(/&amp;apos;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;lt;/g, '<')
    .replace(/&lt;/g, '<')
    .replace(/&amp;gt;/g, '>')
    .replace(/&gt;/g, '>')
    .replace(/&amp;amp;/g, '&')
    .replace(/&amp;/g, '&');
}

// SERVER ONLY. The transcript cache is shared across all users, so it is written
// with the Admin SDK and firestore.rules denies clients any direct access to it.
// Clients reach transcripts through /api/transcripts. Do not import this module
// into a client component.
const cacheDoc = (videoId: string) =>
  getAdminFirestore().collection(TRANSCRIPTS_COLLECTION).doc(videoId);

// The cache stores segments as a JSON string. Prose is always derived from those
// segments here, so the cache-hit and fresh-fetch paths cannot drift apart and
// hand the model a JSON blob instead of readable text.
function toVideoTranscript(
  videoId: string,
  segments: TranscriptSegment[],
  language: string,
  fetchedAt: Date
): VideoTranscript {
  return {
    videoId,
    transcript: segments.map((s) => s.text).join(' '),
    segments,
    language,
    fetchedAt,
  };
}

async function readCache(videoId: string): Promise<VideoTranscript | null> {
  const snap = await cacheDoc(videoId).get();
  if (!snap.exists) return null;

  const data = snap.data();
  if (!data?.transcript) return null;

  try {
    const segments = JSON.parse(data.transcript) as TranscriptSegment[];
    if (!Array.isArray(segments) || segments.length === 0) return null;
    const fetchedAtMs = data.fetchedAt?.toMillis?.() ?? data.fetchedAt ?? Date.now();
    return toVideoTranscript(videoId, segments, data.language || TRANSCRIPT_LANGUAGE, new Date(fetchedAtMs));
  } catch {
    // Malformed entry: treat as a miss so it is refetched and overwritten.
    return null;
  }
}

async function writeCache(
  videoId: string,
  segments: TranscriptSegment[],
  video?: YouTubeVideo
): Promise<void> {
  await cacheDoc(videoId).set(
    {
      transcript: JSON.stringify(segments),
      title: video?.title || '',
      description: video?.description || '',
      channelName: video?.channelName || '',
      duration: video?.duration || '',
      fetchedAt: Timestamp.fromMillis(Date.now()),
      language: TRANSCRIPT_LANGUAGE,
    },
    { merge: true }
  );
}

// Pull the transcript straight from YouTube. Returns null when a video has no
// usable captions.
//
// youtube-transcript reaches captions through InnerTube's ANDROID client, which
// is exempt from the proof-of-origin token that now gates the web timedtext
// endpoint. It pins a YouTube app client version internally, so if transcripts
// start coming back empty across the board, bumping this package is the first
// thing to try.
async function fetchSegments(videoId: string): Promise<TranscriptSegment[] | null> {
  // Without an explicit language the API returns whichever track happens to be
  // first, which on multi-language videos is often not English.
  const raw = await YoutubeTranscript.fetchTranscript(videoId, { lang: TRANSCRIPT_LANGUAGE });

  const segments: TranscriptSegment[] = raw.map((s) => ({
    text: decodeEntities(s.text).trim(),
    start: s.offset / 1000,     // API reports milliseconds
    duration: s.duration / 1000,
  }));

  return segments.length > 0 ? segments : null;
}

// Fetch transcript with caching
export async function getTranscript(
  videoId: string,
  video?: YouTubeVideo
): Promise<VideoTranscript | null> {
  try {
    const cached = await readCache(videoId);
    if (cached) return cached;

    const segments = await fetchSegments(videoId);
    if (!segments) return null;

    await writeCache(videoId, segments, video);

    return toVideoTranscript(videoId, segments, TRANSCRIPT_LANGUAGE, new Date());
  } catch (error) {
    console.error(`Error fetching transcript for video ${videoId}:`, error);
    await probeInnerTube(videoId);
    return null;
  }
}

// ponytail: TEMPORARY diagnostic — remove once we know whether Cloud Run can
// still list caption tracks. youtube-transcript swallows the InnerTube result,
// so log the raw status per client to see what YouTube returns from a
// datacenter IP.
const PROBE_CLIENTS = [
  { clientName: 'ANDROID', clientVersion: '20.10.38', ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)' },
  { clientName: 'WEB', clientVersion: '2.20261101.00.00', ua: 'Mozilla/5.0' },
  { clientName: 'IOS', clientVersion: '20.10.4', ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X)' },
  { clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER', clientVersion: '2.0', ua: 'Mozilla/5.0' },
];

async function probeInnerTube(videoId: string): Promise<void> {
  for (const c of PROBE_CLIENTS) {
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': c.ua },
        body: JSON.stringify({
          context: { client: { clientName: c.clientName, clientVersion: c.clientVersion } },
          videoId,
        }),
      });
      const data = await res.json().catch(() => null);
      const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      const url: string | undefined = tracks?.[0]?.baseUrl;
      console.warn('[transcript-probe]', JSON.stringify({
        videoId,
        client: c.clientName,
        http: res.status,
        playability: data?.playabilityStatus?.status,
        reason: data?.playabilityStatus?.reason,
        tracks: Array.isArray(tracks) ? tracks.length : 0,
        ipBound: url ? !/[?&]ip=0\.0\.0\.0/.test(url) : undefined,
      }));
    } catch (e) {
      console.warn('[transcript-probe]', JSON.stringify({ videoId, client: c.clientName, error: String(e) }));
    }
  }
}

// Every transcript route (/api/transcripts, chat, generate) takes the video list
// from the client, and the rate limit counts requests, not videos. So the batch
// is capped here, or one request could pull thousands of transcripts into the
// shared cache. Extras are dropped rather than rejected so a legitimate oversized
// selection degrades to "no transcript" instead of failing the whole request.
const MAX_VIDEOS = 30;
// The id becomes a Firestore doc path; a slash would write to a nested path.
const VIDEO_ID = /^[\w-]{11}$/;

// Fetch multiple transcripts
export async function getMultipleTranscripts(
  requested: YouTubeVideo[]
): Promise<Map<string, VideoTranscript>> {
  const transcripts = new Map<string, VideoTranscript>();
  const videos = requested
    .filter((v) => typeof v?.id === 'string' && VIDEO_ID.test(v.id))
    .slice(0, MAX_VIDEOS);
  if (videos.length < requested.length) {
    console.warn(`Transcript batch trimmed: ${requested.length} requested, ${videos.length} fetched`);
  }

  // Fetch transcripts in parallel with error handling
  const promises = videos.map(async (video) => {
    try {
      const transcript = await getTranscript(video.id, video);
      if (transcript) {
        transcripts.set(video.id, transcript);
      }
    } catch (error) {
      console.error(`✗ Error fetching transcript for ${video.title}:`, error);
    }
  });

  await Promise.allSettled(promises); // Use allSettled to not fail if some transcripts fail

  return transcripts;
}

// Check if transcript is available for a video
export async function hasTranscript(videoId: string): Promise<boolean> {
  try {
    if (await readCache(videoId)) return true;
    return !!(await fetchSegments(videoId));
  } catch {
    return false;
  }
}
