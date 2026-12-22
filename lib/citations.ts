import type { Source, Video } from '@/types';
import { parseDuration } from './format';

export const CITE = 'cite:';

export const toSources = (videos: Video[]): Source[] =>
  videos.map(({ id, title, channelName, url, duration }) => ({ videoId: id, title, channelName, url, duration }));

export const videoUrl = (videoId: string, seconds?: number) =>
  `https://www.youtube.com/watch?v=${videoId}${seconds === undefined ? '' : `&t=${seconds}s`}`;

// [2 @ 14:07], [2 @ 1:14:07], [1, 4 @ 3:40]. The trailing (?!\() leaves already linked citations alone.
const TIMED = /\[(\d+(?:\s*,\s*\d+)*)\s*@\s*(\d{1,3}(?::\d{2}){1,2})\](?!\()/g;
// Bare [2], but not a link "[2](…)" or a reference definition "[2]: …".
const BARE = /\[(\d+)\](?![(:])/g;
const CODE = /(```[\s\S]*?```|`[^`\n]+`)/;

/** A citation resolves only if the source exists and the time falls inside the video: models invent both. */
function valid(sources: Source[], n: number, seconds?: number): boolean {
  const s = sources[n - 1];
  if (!s) return false;
  const length = parseDuration(s.duration || '0');
  return seconds === undefined || length === 0 || seconds <= length;
}
const numbers = (list: string) => list.split(',').map((n) => parseInt(n, 10));

/** Turns citations into markdown links the renderer can style. Invalid ones stay plain text. */
export function linkCitations(markdown: string, sources: Source[]): string {
  if (!sources.length) return markdown;
  return markdown
    .split(CODE)
    .map((chunk, i) =>
      i % 2
        ? chunk
        : chunk
            .replace(TIMED, (match, list: string, stamp: string) => {
              const t = parseDuration(stamp);
              const ns = numbers(list);
              return ns.every((n) => valid(sources, n, t)) ? ns.map((n) => `[${n} @ ${stamp}](${CITE}${n}:${t})`).join('') : match;
            })
            .replace(BARE, (match, n: string) => (valid(sources, +n) ? `[${n}](${CITE}${n})` : match)),
    )
    .join('');
}

/** For each source, the distinct moments cited, in time order. */
export function citedMoments(markdown: string, sources: Source[]): number[][] {
  const moments = sources.map(() => new Set<number>());
  for (const [i, chunk] of markdown.split(CODE).entries()) {
    if (i % 2) continue;
    for (const [, list, stamp] of chunk.matchAll(TIMED)) {
      const t = parseDuration(stamp);
      for (const n of numbers(list)) if (valid(sources, n, t)) moments[n - 1].add(t);
    }
  }
  return moments.map((s) => [...s].sort((a, b) => a - b));
}
