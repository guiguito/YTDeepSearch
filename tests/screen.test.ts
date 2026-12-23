import { expect, test } from 'vitest';
import type { Transcript } from '@/types';
import { nearlySilent, screenCost, screenNeeds } from '@/lib/ai/screen';
import { withMarkers } from '@/lib/ai/sources';
import { moments } from '@/lib/frames';

/** `n` lit dots out of 1000 from `from` on: enough of a pattern not to count as an empty screen. */
const picture = (from: number, n: number) => Uint8Array.from({ length: 1000 }, (_, i) => (i >= from && i < from + n ? 255 : 0));
const empty = new Uint8Array(1000);

test('the fullest picture before a change is kept, without empty ones and copies', async () => {
  const slide = [picture(0, 200), picture(0, 220), picture(0, 260)];
  expect(await moments([empty, ...slide, picture(500, 300), ...slide, picture(700, 300)], 9)).toEqual([3, 4, 8]);
});
test('typing is looked at now and then', async () => {
  const typed = Array.from({ length: 40 }, (_, i) => picture(0, 100 + i * 5));
  expect(await moments(typed, 99)).toEqual([5, 15, 25, 35]);
});
test('there are never more than asked for', async () => {
  const all = Array.from({ length: 50 }, (_, i) => picture((i * 70) % 850, 150));
  expect(await moments(all, 7)).toHaveLength(7);
});

const t = (n: number): Transcript => ({ videoId: 'v', language: 'en', auto: true, video: null, segments: Array.from({ length: n }, (_, i) => ({ text: 'two words', start: i * 5, duration: 5 })) });
test('silence is told from speech, and what was shown does not count as said', () => {
  expect(nearlySilent(null, 600)).toBe(true);
  expect(nearlySilent(t(120), 600)).toBe(false);
  expect(nearlySilent({ ...t(1), segments: [{ text: 'a b c '.repeat(200), start: 0, duration: 0, shown: true }] }, 600)).toBe(true);
});
test('the price has a ceiling, however long the video', () => {
  const price = { promptPrice: 8.4e-8, completionPrice: 2.4e-7 };
  expect(screenCost(price, false, 600)).toBe(screenCost(price, false, 10_000));
  expect(screenCost(price, true, 800)).toBe(screenCost(price, true, 10_000));
  expect(screenCost(price, false, 600)).toBeLessThan(0.04);
});
test('who cannot be shown pictures says so', () => {
  expect(screenNeeds({ provider: 'vibe' }, { name: 'Vibe' }, 60)).toContain('Vibe can’t');
  expect(screenNeeds({}, { name: 'Blind', sees: false }, 60)).toContain('Blind can’t');
  expect(screenNeeds({}, { name: 'Old list', sees: null }, 60)).toBeNull();
  expect(screenNeeds({ provider: 'codex' }, { name: 'Codex' }, 4 * 3600)).toContain('three hours');
});
test('what was shown has its own mark, and so do the words after it', () => {
  const segments = [{ text: 'one', start: 0, duration: 5 }, { text: '[On screen: 7]', start: 7, duration: 0, shown: true }, { text: 'two', start: 10, duration: 5 }, { text: 'three', start: 15, duration: 5 }];
  expect(withMarkers(segments, 999)).toBe('(0:00) one (0:07) [On screen: 7] (0:10) two three');
});
