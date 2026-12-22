import type { Transcript, Segment, Video } from '@/types';
import { clock } from '../format';

const MARKER_EVERY = 30;

/**
 * Transcript as prose with a time marker every 30 seconds, so the model can cite a
 * moment. Markers use (12:34): square brackets are the citation syntax, and the model
 * would echo them back as if they were sources.
 */
function withMarkers(segments: Segment[], cap: number): string {
  const out: string[] = [];
  let used = 0;
  let next = 0;
  for (const s of segments) {
    let piece = s.text;
    if (s.start >= next) {
      piece = `(${clock(s.start)}) ${piece}`;
      next = s.start + MARKER_EVERY;
    }
    if (used + piece.length + 1 > cap) {
      out.push('(transcript shortened here)');
      break;
    }
    out.push(piece);
    used += piece.length + 1;
  }
  return out.join(' ');
}

/** Position in `videos` is the number the model cites, so keep the order stable. */
export function sourceBlock(videos: Video[], transcripts: Record<string, Transcript | undefined>, cap: number): string {
  return videos
    .map((v, i) => {
      const head = `[${i + 1}] "${v.title}" by ${v.channelName} (${v.duration})`;
      const t = transcripts[v.id];
      return t
        ? `${head}\n${withMarkers(t.segments, cap)}`
        : `${head}\n(no transcript: use only this description, and cite it as [${i + 1}] with no time)\n${v.description}`;
    })
    .join('\n---\n');
}

/** Characters allowed per transcript so all of them fit in 60% of the model's context. */
export const charCap = (context: number, videos: number, max: number) =>
  Math.max(2000, Math.min(max, Math.floor(((context || 128_000) * 0.6 * 3.5) / Math.max(1, videos))));

export const CITATION_RULES = `- Cite sources inline as [n @ m:ss]: the source number, then the timestamp of the passage the claim comes from, e.g. [2 @ 14:07]. The timestamps in the transcripts are the (m:ss) markers.
- Use the nearest marker at or before the passage. Never invent a timestamp. For a source with no transcript, or a claim that spans the whole video, write [n] alone.
- Cite every substantive claim. Multiple sources for one claim: [1 @ 3:12][4 @ 0:45].`;
