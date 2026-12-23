import { describe, expect, it } from 'vitest';
import { citedClaims, citedMoments, onlyCited, linkCitations, videoUrl } from '@/lib/citations';

const s = (videoId: string, duration: string) => ({ videoId, title: videoId, channelName: 'c', url: '', duration });
const sources = [s('aaa', '20:00'), s('bbb', '1:30:00')];
const link = (t: string) => linkCitations(t, sources);

describe('linkCitations', () => {
  it('links times, long times, lists and bare numbers', () => {
    expect(link('a [1 @ 12:34].')).toBe('a [1 @ 12:34](cite:1:754:0).');
    expect(link('a [2 @ 1:02:03]')).toBe('a [2 @ 1:02:03](cite:2:3723:0)');
    expect(link('a [1, 2 @ 3:40]')).toBe('a [1 @ 3:40](cite:1:220:0)[2 @ 3:40](cite:2:220:1)');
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

it('finds what each citation supports, numbered like the links', () => {
  const text = '## Bread\n- Salt slows it a little. **Feed** the starter daily [1 @ 2:05][2 @ 1:00]. Yes. [1 @ 3:00] Bake it in a very hot oven [1 @ 4:00] [9 @ 1:00]\n`[1 @ 1:00]`';
  const fed = 'Salt slows it a little. Feed the starter daily';
  expect(citedClaims(text, sources)).toEqual([
    { videoId: 'aaa', seconds: 125, text: fed },
    { videoId: 'bbb', seconds: 60, text: fed },
    { videoId: 'aaa', seconds: 180, text: `${fed}. Yes.` },
    { videoId: 'aaa', seconds: 240, text: 'Bake it in a very hot oven' },
  ]);
  expect(link(text).match(/cite:[\d:]+/g)).toEqual(['cite:1:125:0', 'cite:2:60:1', 'cite:1:180:2', 'cite:1:240:3']);
});

it('drops sources never cited and renumbers the rest', () => {
  const r = onlyCited('B [2 @ 1:00]. Code `[2]`. Gone [9 @ 1:00]. Again [2].', sources);
  expect(r.text).toBe('B [1 @ 1:00]. Code `[2]`. Gone [9 @ 1:00]. Again [1].');
  expect(r.sources.map((s) => s.videoId)).toEqual(['bbb']);
  expect(onlyCited('Nothing cited', sources).sources).toBe(sources);
  // An updated report: its own sources keep their numbers, and only cited new ones join them.
  const more = [...sources, s('ccc', '9:00'), s('ddd', '9:00')];
  const u = onlyCited('New [4 @ 1:00]. Old [2 @ 1:00].', more, 2);
  expect([u.text, u.sources.map((x) => x.videoId)]).toEqual(['New [3 @ 1:00]. Old [2 @ 1:00].', ['aaa', 'bbb', 'ddd']]);
});

it('collects cited moments per source', () => {
  expect(citedMoments('[1 @ 3:00] [1, 2 @ 1:00] [1 @ 3:00] [1 @ 59:00] `[2 @ 9:00]`', sources)).toEqual([[60, 180], [60]]);
});
it('builds YouTube links', () => {
  expect(videoUrl('x')).toBe('https://www.youtube.com/watch?v=x');
  expect(videoUrl('x', 0)).toBe('https://www.youtube.com/watch?v=x&t=0s');
});

it('keeps inline code in a claim, but takes no citation from code', () => {
  const s = [{ videoId: 'v', title: '', channelName: '', url: '', duration: '10:00' }];
  const text = 'Assigning a `String` moves it, so `a[1 @ 0:05]` is gone [1 @ 1:00].\n\n```\nlet b = a; [1 @ 2:00]\n```\nPassing `&vec` only borrows the vector [1 @ 3:00].';
  expect(citedClaims(text, s)).toEqual([
    { videoId: 'v', seconds: 60, text: 'Assigning a String moves it, so a 1 @ 0:05 is gone' },
    { videoId: 'v', seconds: 180, text: 'Passing &vec only borrows the vector' },
  ]);
});
