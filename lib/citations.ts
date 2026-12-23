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
  let nth = 0;
  return markdown
    .split(CODE)
    .map((chunk, i) =>
      i % 2
        ? chunk
        : chunk
            .replace(TIMED, (match, list: string, stamp: string) => {
              const t = parseDuration(stamp);
              const ns = numbers(list);
              return ns.every((n) => valid(sources, n, t)) ? ns.map((n) => `[${n} @ ${stamp}](${CITE}${n}:${t}:${nth++})`).join('') : match;
            })
            .replace(BARE, (match, n: string) => (valid(sources, +n) ? `[${n}](${CITE}${n})` : match)),
    )
    .join('');
}

export interface Claim { videoId: string; seconds: number; text: string }

const spoken = (s: string) => s.replace(TIMED, '').replace(BARE, '').replace(/[*_#>|`]+/g, ' ').replace(/\s+/g, ' ').replace(/ (?=[.,;:!?])/g, '').replace(/^[\s.,;:!?-]+/, '').trim();

/** The words alone, line by line: no citations, no Markdown. Hashtags stay. */
export const plain = (markdown: string) => markdown
  .replace(TIMED, '').replace(BARE, '')
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/^\s*\|?[\s:|-]*-{3}[\s:|-]*$/gm, '')
  .replace(/^ {0,3}(#{1,6}|>)\s+/gm, '')
  .replace(/(\*\*|__|`)(?=\S)(.+?)\1/g, '$2')
  .replace(/(?<![\w*])([*_])(?=\S)([^*_\n]+?)\1(?![\w*])/g, '$2')
  .replace(/[ \t]+(?=[.,;:!?)]|$)/gm, '')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

/**
 * What each timed citation is there to support: the text since the citation before it, on the same line.
 * Citations side by side share it. In the order `linkCitations` numbers them.
 */
export function citedClaims(markdown: string, sources: Source[]): Claim[] {
  const claims: Claim[] = [];
  // Inline code is part of its sentence, but holds no citations. A block of code is not text at all.
  const text = markdown.split(CODE).map((chunk, i) => (i % 2 === 0 ? chunk : chunk.startsWith('```') ? '\n' : chunk.replace(/[[\]]/g, ' '))).join('');
  let from = 0;
  let words = '';
  for (const m of text.matchAll(TIMED)) {
    const seconds = parseDuration(m[2]);
    const ns = numbers(m[1]);
    if (!ns.every((n) => valid(sources, n, seconds))) continue;
    const line = text.lastIndexOf('\n', m.index) + 1;
    const since = spoken(text.slice(Math.max(line, from), m.index));
    // "Yes." says nothing alone, so it is read with what comes before it.
    if (since) words = since.length < 25 ? spoken(text.slice(line, m.index)).slice(-300) : since.slice(-700);
    else if (line > from) words = '';
    from = m.index + m[0].length;
    for (const n of ns) claims.push({ videoId: sources[n - 1].videoId, seconds, text: words });
  }
  return claims;
}

/**
 * Drops the sources a text never cites, and renumbers the rest in the order they first appear.
 * The first `keep` stay as they are, cited or not: earlier versions of the text count on their numbers.
 */
export function onlyCited(markdown: string, sources: Source[], keep = 0): { text: string; sources: Source[] } {
  const chunks = markdown.split(CODE);
  const order = Array.from({ length: keep }, (_, i) => i + 1);
  const renumber = (n: number) => {
    if (!sources[n - 1]) return n;
    if (!order.includes(n)) order.push(n);
    return order.indexOf(n) + 1;
  };
  const text = chunks
    .map((chunk, i) => (i % 2 ? chunk : chunk.replace(/\[(\d+(?:\s*,\s*\d+)*)(\s*@\s*\d{1,3}(?::\d{2}){1,2})?\](?![(:])/g, (match, list: string, at = '') => {
      const ns = numbers(list);
      return ns.every((n) => sources[n - 1]) ? `[${ns.map(renumber).join(', ')}${at}]` : match;
    })))
    .join('');
  return order.length ? { text, sources: order.map((n) => sources[n - 1]) } : { text: markdown, sources };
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
