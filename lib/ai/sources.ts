import { VideoTranscript, TranscriptSegment } from '@/types';

/** Seconds -> "m:ss" or "h:mm:ss". Inverse of parseDuration in lib/utils/dateUtils. */
export function formatTimestamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

/** How often a time marker is planted in the transcript text, in seconds. */
const MARKER_INTERVAL_SECONDS = 30;

/**
 * Renders a transcript as prose with periodic time markers, so the model can
 * cite the moment a claim comes from rather than just the video.
 *
 * Markers are parenthesised — (12:34), never [12:34] — because square brackets
 * are the citation syntax and the model will happily echo a bracketed number
 * back as if it were a source reference.
 */
function withTimeMarkers(segments: TranscriptSegment[], charCap: number): string {
  const out: string[] = [];
  let used = 0;
  let nextMarkerAt = 0;

  for (const segment of segments) {
    const text = segment.text.trim();
    if (!text) continue;

    let piece = text;
    if (segment.start >= nextMarkerAt) {
      piece = `(${formatTimestamp(segment.start)}) ${text}`;
      nextMarkerAt = segment.start + MARKER_INTERVAL_SECONDS;
    }

    if (used + piece.length + 1 > charCap) break;
    out.push(piece);
    used += piece.length + 1;
  }

  return out.join(' ');
}

export interface SourceVideo {
  id: string;
  title: string;
  channelName: string;
  duration?: string;
  url?: string;
  description?: string;
}

/**
 * The numbered `Sources:` block both stream routes put in their system prompt.
 * Index+1 here is the `[n]` the model cites, and it matches the order of the
 * `videos` array the client sent — keep those aligned or citations point at the
 * wrong video.
 */
export function buildSourceBlock(
  videos: SourceVideo[],
  transcripts: Map<string, VideoTranscript>,
  charCap: number
): string {
  return videos
    .map((video, i) => {
      const transcript = transcripts.get(video.id);
      const header = [
        `[${i + 1}] "${video.title}" — ${video.channelName}`,
        video.duration,
        video.url,
      ]
        .filter(Boolean)
        .join(' · ');

      if (!transcript?.segments?.length) {
        const body = transcript?.transcript
          ? transcript.transcript.substring(0, charCap)
          : `${video.description || ''}\n(no transcript available; use the description only)`;
        return `${header}\n(no timestamps available for this source — cite it as [${i + 1}] with no time)\n${body}`;
      }

      return `${header}\n${withTimeMarkers(transcript.segments, charCap)}`;
    })
    .join('\n---\n');
}

/** The citation contract, shared by both stream prompts so they cannot drift. */
export const CITATION_RULES = `- Cite sources inline as [n @ m:ss] — the source number, then the timestamp of the passage the claim comes from, e.g. [2 @ 14:07]. The timestamps in the transcripts are the (m:ss) markers.
- Use the nearest marker at or before the passage. Never invent a timestamp, and never cite a time for a source marked as having no timestamps — write [n] alone for those, and for claims that span the whole video.
- Cite every substantive claim. Multiple sources for one claim: [1 @ 3:12][4 @ 0:45].`;
