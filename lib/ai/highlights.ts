import type { Highlight, Settings, Transcript, Video } from '@/types';
import { backend, type TextRequest } from '../backend';
import { clock } from '../format';
import type { ContentType } from './contentTypes';
import { draftRequest } from './write';

/** Seconds kept on each side of a highlight, so a quote is never read out of its context. */
const AROUND = 30;

/** Only what surrounds the highlights. */
export const around = (t: Transcript, starts: number[]): Transcript =>
  ({ ...t, segments: t.segments.filter((s) => starts.some((at) => s.start + s.duration > at - AROUND && s.start < at + AROUND)) });

/** A document built on what the user marked, rather than on whole videos. */
export async function fromHighlights(highlights: Highlight[], type: ContentType, instructions: string, o: { settings: Settings; modelContext: number }): Promise<{ request: TextRequest; videos: Video[]; topic: string }> {
  const videos = [...new Map(highlights.map((h) => [h.videoId, h.video])).values()];
  const transcripts: Record<string, Transcript | undefined> = {};
  for (const v of videos) {
    const mine = highlights.filter((h) => h.videoId === v.id);
    // The highlights themselves are enough if the transcript is gone.
    const t = await backend.transcript(v.id).catch(() => null);
    transcripts[v.id] = t
      ? around(t, mine.map((h) => h.start))
      : { videoId: v.id, language: '', auto: true, video: v, segments: mine.map((h) => ({ text: h.text, start: h.start, duration: 5 })).sort((a, b) => a.start - b.start) };
  }
  const topic = videos.slice(0, 3).map((v) => v.title).join('; ').slice(0, 300);
  const marked = highlights.map((h) => `- [${videos.findIndex((v) => v.id === h.videoId) + 1} @ ${clock(h.start)}] "${h.text}"${h.note ? `\n  Their note: ${h.note}` : ''}`).join('\n');
  const wanted = `Build it on these passages, which the user marked as important. Cover each of them, use their notes, and use the text around them only for context:\n${marked}${instructions ? `\n${instructions}` : ''}`;
  return { request: draftRequest({ topic, videos, transcripts, projectId: null, ...o }, type, wanted), videos, topic };
}
