import { parseDuration } from '@/lib/utils/dateUtils';
import type { CitationSource } from '@/types';

export const CITATION_PROTOCOL = 'ydscite:';

/** Selection -> the minimum a citation needs to resolve and to be bounds-checked. */
export const toCitationSources = (
  videos: { id: string; title: string; channelName: string; url: string; duration: string }[]
): CitationSource[] =>
  videos.map((v) => ({
    videoId: v.id,
    title: v.title,
    channelName: v.channelName,
    url: v.url,
    duration: v.duration,
  }));

/**
 * [2 @ 14:07] or [2 @ 1:14:07], and the multi-index form [1, 4 @ 3:40].
 * Requiring the `@` is what keeps this safe: bare "[1]", ordered lists and
 * reference-link definitions never match here. The trailing (?!\() keeps the
 * rewrite idempotent — an already-linked citation is not linked again.
 */
const TIMED_CITATION = /\[(\d+(?:\s*,\s*\d+)*)\s*@\s*(\d{1,2}(?::\d{2}){1,2})\](?!\()/g;

/**
 * Bare "[2]" for sources with no transcript. Guarded against the two things
 * that look identical in markdown: an existing link "[2](...)" and a reference
 * definition "[2]: https://…".
 */
const BARE_CITATION = /\[(\d+)\](?![(:])/g;

export const youtubeUrl = (source: CitationSource, seconds?: number) => {
  const base = source.url || `https://www.youtube.com/watch?v=${source.videoId}`;
  if (seconds === undefined) return base;
  return `${base}${base.includes('?') ? '&' : '?'}t=${seconds}s`;
};

/**
 * Rewrites citations into real markdown links so react-markdown renders them as
 * anchors we can style, rather than as literal text.
 *
 * Everything is validated first: an out-of-range source number, or a timestamp
 * past the end of that video (models do invent times beyond the transcript
 * truncation point), is left as plain text rather than turned into a link that
 * goes somewhere wrong.
 */
export function linkifyCitations(markdown: string, sources: CitationSource[]): string {
  if (!sources.length || !markdown) return markdown;

  const resolve = (n: number) => (n >= 1 && n <= sources.length ? sources[n - 1] : null);

  const rewrite = (text: string) =>
    text
      .replace(TIMED_CITATION, (match, indices: string, stamp: string) => {
        const seconds = parseDuration(stamp);
        const parts = indices.split(',').map((n) => parseInt(n.trim(), 10));

        const links = parts.map((n) => {
          const source = resolve(n);
          if (!source) return null;
          // Reject a time past the end of the video.
          const limit = source.duration ? parseDuration(source.duration) : null;
          if (limit !== null && limit > 0 && seconds > limit) return null;
          return `[${n} @ ${stamp}](${CITATION_PROTOCOL}${youtubeUrl(source, seconds)})`;
        });

        return links.every(Boolean) ? links.join('') : match;
      })
      .replace(BARE_CITATION, (match, index: string) => {
        const source = resolve(parseInt(index, 10));
        if (!source) return match;
        return `[${index}](${CITATION_PROTOCOL}${youtubeUrl(source)})`;
      });

  // Never rewrite inside fenced blocks or inline code — split keeps the
  // delimiters, so the odd indices are the code spans and are passed through.
  return markdown
    .split(/(```[\s\S]*?```|`[^`\n]+`)/)
    .map((chunk, i) => (i % 2 === 0 ? rewrite(chunk) : chunk))
    .join('');
}
