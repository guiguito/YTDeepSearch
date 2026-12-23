import { describe, expect, it } from 'vitest';
import type { Video } from '@/types';
import { chapterLines, mostReplayed } from '@/lib/chapters';
import { arrange, NO_FILTERS } from '@/lib/filters';
import { fits, snippet } from '@/lib/palette';
import { finished, resumeAt, started } from '@/lib/watched';

describe('chapters', () => {
  const lines = [0, 10, 20, 30].map((start) => ({ start, duration: 10, text: '' }));
  it('open at the line most of which they cover', () => {
    const c = (start: number) => ({ start, title: String(start) });
    expect([...chapterLines([c(0), c(12), c(27), c(28), c(99)], lines)]).toEqual([[0, [c(0)]], [1, [c(12)]], [3, [c(27), c(28)]]]);
  });
  it('the most replayed second is a peak, and never the opening', () => {
    expect(mostReplayed([1, 0.2, 0.3, 0.9, 0.4, 0.5, 0.1, 0, 0, 0], 100)).toBe(30);
    expect(mostReplayed([1, 0.9, 0.5, 0.2, 0], 100)).toBeNull();
    expect(mostReplayed([], 100)).toBeNull();
  });
});

describe('where to go on', () => {
  it('is nowhere for a video just opened or finished', () => {
    expect([undefined, { at: 5, length: 100 }, { at: 50.7, length: 100 }, { at: 96, length: 100 }].map(resumeAt)).toEqual([0, 0, 50, 0]);
    expect([started({ at: 96, length: 100 }), finished({ at: 96, length: 100 }), finished({ at: 50, length: 100 })]).toEqual([true, true, false]);
  });
});

describe('filters', () => {
  const now = 1e12;
  const v = (id: string, duration: string, days: number | null, viewCount: number) => ({ id, duration, viewCount, publishedAt: days === null ? null : now - days * 864e5 }) as Video;
  const all = [v('a', '3:59', 400, 5), v('b', '4:00', 3, 1), v('c', '1:00:00', null, 9)];
  const ids = (f: object, list: boolean) => arrange(all, { ...NO_FILTERS, ...f }, list, now).map((x) => x.id).join('');
  it('narrow lists here, but leave searches to YouTube, which only ignores newest', () => {
    expect([ids({}, true), ids({ length: 'short' }, true), ids({ length: 'medium' }, true), ids({ length: 'long' }, true)]).toEqual(['abc', 'a', 'b', 'c']);
    expect([ids({ date: 'week' }, true), ids({ sort: 'views' }, true), ids({ sort: 'newest' }, true)]).toEqual(['b', 'cab', 'bac']);
    expect([ids({ length: 'short', sort: 'views' }, false), ids({ sort: 'newest' }, false)]).toEqual(['abc', 'bac']);
  });
});

describe('finding anything', () => {
  it('takes words in any order, without accents', () => {
    expect([fits('pate lev', 'Levain et pâte'), fits('sun probe', 'Probe', 'the Sun'), fits('sun moon', 'the Sun'), fits('', 'x')]).toEqual([true, true, false, true]);
  });
  it('shows the match, not the start of the passage', () => {
    const long = `${'word '.repeat(20)}then \u0002feed\u0003 it`;
    expect(snippet(long)).toMatch(/^…(word ){3,4}then \u0002feed\u0003 it$/);
    expect(snippet('please \u0002feed\u0003 it')).toBe('please \u0002feed\u0003 it');
    expect(snippet('no match')).toBe('no match');
  });
});
