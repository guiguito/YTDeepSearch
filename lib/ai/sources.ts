import type { Hit, Transcript, Segment, Video } from '@/types';
import { clock } from '../format';

const MARKER_EVERY = 30;

/**
 * Transcript as prose with a time marker every 30 seconds, so the model can cite a
 * moment. Markers use (12:34): square brackets are the citation syntax, and the model
 * would echo them back as if they were sources.
 */
export function withMarkers(segments: Segment[], cap: number): string {
  const pieces: string[] = [];
  let next = 0;
  for (const s of segments) {
    if (s.start >= next || !pieces.length || s.shown) {
      pieces.push(`(${clock(s.start)}) ${s.text}`);
      // The words after what was shown get a mark of their own again.
      next = s.shown ? s.start : s.start + MARKER_EVERY;
    } else pieces[pieces.length - 1] += ` ${s.text}`;
  }
  const total = pieces.reduce((n, p) => n + p.length + 1, 0);
  if (total <= cap) return pieces.join(' ');
  // Too long: keep pieces from start to end, rather than only the beginning.
  const keep = Math.max(1, Math.floor((pieces.length * cap) / total));
  return `(transcript shortened: parts between these passages are left out)\n${Array.from({ length: keep }, (_, i) => pieces[Math.floor((i * pieces.length) / keep)]).join('\n')}`;
}

export const isCut = (transcripts: (Transcript | undefined)[], cap: number) =>
  transcripts.some((t) => t && t.segments.reduce((n, s) => n + s.text.length + 1, 0) > cap);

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

/** Only the passages found for a question, under the same numbers as `sourceBlock`. */
export const passageBlock = (videos: Video[], hits: Hit[], first = 1) =>
  videos
    .flatMap((v, i) => {
      const mine = hits.filter((h) => h.videoId === v.id).sort((a, b) => a.start - b.start);
      return mine.length ? `[${i + first}] "${v.title}" by ${v.channelName} (${v.duration})\n${mine.map((h) => `(${clock(h.start)}) ${plain(h.text)}`).join('\n')}` : [];
    })
    .join('\n---\n');
/** A passage without its search marks. */
export const plain = (text: string) => text.replace(/[\u0002\u0003]/g, '');

/** Characters allowed per transcript so all of them fit in 60% of the model's context. */
export const charCap = (context: number, videos: number, max: number) =>
  Math.max(2000, Math.min(max, Math.floor(((context || 128_000) * 0.6 * 3.5) / Math.max(1, videos))));

export const CITATION_RULES = `- Cite sources inline as [n @ m:ss]: the source number, then the timestamp of the passage the claim comes from, e.g. [2 @ 14:07]. The timestamps in the transcripts are the (m:ss) markers.
- Use the nearest marker at or before the passage. Never invent a timestamp. For a source with no transcript, or a claim that spans the whole video, write [n] alone.
- Cite every substantive claim. Multiple sources for one claim: [1 @ 3:12][4 @ 0:45].`;
