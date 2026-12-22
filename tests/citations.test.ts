import { describe, expect, it } from 'vitest';
import { citedMoments, linkCitations, videoUrl } from '@/lib/citations';

const s = (videoId: string, duration: string) => ({ videoId, title: videoId, channelName: 'c', url: '', duration });
const sources = [s('aaa', '20:00'), s('bbb', '1:30:00')];
const link = (t: string) => linkCitations(t, sources);

describe('linkCitations', () => {
  it('links times, long times, lists and bare numbers', () => {
    expect(link('a [1 @ 12:34].')).toBe('a [1 @ 12:34](cite:1:754).');
    expect(link('a [2 @ 1:02:03]')).toBe('a [2 @ 1:02:03](cite:2:3723)');
    expect(link('a [1, 2 @ 3:40]')).toBe('a [1 @ 3:40](cite:1:220)[2 @ 3:40](cite:2:220)');
    expect(link('a [2]')).toBe('a [2](cite:2)');
  });
  it.each([
    ['unknown source', 'a [7 @ 1:00] [7]'],
    ['time past the end of the video', 'a [1 @ 47:00]'],
    ['a list with one bad source', 'a [1, 9 @ 1:00]'],
    ['code', '`x[1]` and\n```\ny[1 @ 2:00]\n```'],
    ['reference definitions', '[1]: https://example.com'],
    ['a half-written citation', 'a [1 @ 12:'],
  ])('leaves %s alone', (_, text) => expect(link(text)).toBe(text));
  it('is safe to run twice', () => expect(link(link('a [1 @ 12:34] [2]'))).toBe(link('a [1 @ 12:34] [2]')));
});

it('collects cited moments per source', () => {
  expect(citedMoments('[1 @ 3:00] [1, 2 @ 1:00] [1 @ 3:00] [1 @ 59:00] `[2 @ 9:00]`', sources)).toEqual([[60, 180], [60]]);
});
it('builds YouTube links', () => {
  expect(videoUrl('x')).toBe('https://www.youtube.com/watch?v=x');
  expect(videoUrl('x', 0)).toBe('https://www.youtube.com/watch?v=x&t=0s');
});
