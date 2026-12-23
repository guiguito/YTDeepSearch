// What can be told about the videos of a project from numbers the app already has. No AI, no network.
import type { Content, Message, SelectedVideo, Source, Transcript } from '@/types';
import { CITE, linkCitations } from './citations';
import { languageName } from './captions';
import { count, parseDuration } from './format';

const DAY = 86_400_000;
const OLD = 2 * 365 * DAY;

export interface Row {
  video: SelectedVideo;
  seconds: number;
  views: number;
  published: number | null;
  /** Null while its transcript is being read. */
  words: number | null;
  language: string;
  /** Citations in the documents and answers of the project. */
  cited: number;
}
export type Words = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: Transcript } | undefined;

/** How often each video is cited in one text. */
export function citations(markdown: string, sources: Source[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const [, n] of linkCitations(markdown, sources).matchAll(new RegExp(`\\]\\(${CITE}(\\d+)`, 'g'))) {
    const id = sources[+n - 1]?.videoId;
    if (id) out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

export function rowsOf(videos: SelectedVideo[], transcripts: Record<string, Words>, documents: Content[], messages: Message[]): Row[] {
  const texts = [...documents, ...messages.filter((m) => m.role === 'assistant')].map((x) => citations(x.content, x.sources));
  return videos.map((video) => {
    const t = transcripts[video.id];
    const data = t?.status === 'ready' ? t.data : null;
    return {
      video,
      seconds: parseDuration(video.duration),
      views: data?.video?.viewCount ?? video.viewCount,
      // Exact once the transcript is read, a guess in search results.
      published: data?.video?.publishedAt ?? video.publishedAt ?? null,
      words: data ? data.segments.reduce((n, s) => n + (s.shown ? 0 : s.text.split(/\s+/).filter(Boolean).length), 0) : t?.status === 'error' ? 0 : null,
      language: data?.language ? languageName(data.language) : '',
      cited: texts.reduce((n, m) => n + (m.get(video.id) ?? 0), 0),
    };
  });
}

export function channels(rows: Row[]): { name: string; videos: number }[] {
  const all = new Map<string, number>();
  for (const { video } of rows) all.set(video.channelName, (all.get(video.channelName) ?? 0) + 1);
  return [...all].map(([name, videos]) => ({ name, videos })).sort((a, b) => b.videos - a.videos);
}

/** What someone relying on these videos should know. Empty when nothing stands out. */
export function remarks(rows: Row[], written: number, now = Date.now()): string[] {
  const out: string[] = [];
  const [top] = channels(rows);
  if (rows.length >= 3 && top.videos > rows.length / 2) {
    out.push(top.videos === rows.length ? `All ${rows.length} videos come from ${top.name}. Another channel may see it differently.` : `${top.videos} of ${rows.length} videos come from ${top.name}, so its view weighs most.`);
  }
  const dates = rows.flatMap((r) => r.published ?? []);
  if (dates.length && now - Math.max(...dates) > OLD) out.push(`The newest video is from ${new Date(Math.max(...dates)).getFullYear()}. Prices, products and software may have changed since.`);
  const mute = rows.filter((r) => r.words === 0).length;
  if (mute) out.push(`${count(mute, 'video')} ${mute === 1 ? 'has' : 'have'} no words to read, so AI knows little about ${mute === 1 ? 'it' : 'them'}.`);
  const unused = rows.filter((r) => !r.cited).length;
  if (written && unused) out.push(unused === rows.length ? 'None of these videos is cited in what was written here.' : `${count(unused, 'video')} ${unused === 1 ? 'is' : 'are'} never cited in what was written here.`);
  return out;
}

/** Puts dots that would overlap above one another. `at` in order, from 0 to 1. Returns the row of each. */
export function lanes(at: number[], gap: number): number[] {
  const ends: number[] = [];
  return at.map((x) => {
    const free = ends.findIndex((end) => x - end >= gap);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = x;
    return lane;
  });
}
