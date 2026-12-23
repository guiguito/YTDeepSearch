import { expect, test } from 'vitest';
import type { Content, Message, SelectedVideo, Transcript } from '@/types';
import { toSources } from '@/lib/citations';
import { citations, lanes, remarks, rowsOf, type Words } from '@/lib/overview';

const NOW = Date.UTC(2026, 11, 23);
const video = (id: string, channelName: string, year = 2026): SelectedVideo => ({ id, title: id, channelName, channelId: '', description: '', thumbnail: '', duration: '10:00', viewCount: 100, publishedAt: Date.UTC(year, 5, 1), url: '' });
const videos = [video('a', 'One'), video('b', 'One'), video('c', 'Two')];
const said = (text: string): Words => ({ status: 'ready', data: { videoId: '', language: 'en', auto: true, video: null, segments: [{ text, start: 0, duration: 5 }, { text: '[On screen: not said]', start: 6, duration: 0, shown: true }] } satisfies Transcript });
const transcripts = { a: said('three words here'), b: said('two words'), c: { status: 'error' } as Words };
const text = (content: string) => ({ content, sources: toSources(videos), role: 'assistant' });

test('citations are counted per video, whatever their form, and invented ones are not', () => {
  expect([...citations('A [1 @ 1:00][1 @ 2:00]. B [1, 2 @ 3:00] and [2]. No [9 @ 1:00], [1 @ 59:00] or `[1 @ 1:00]`.', toSources(videos))]).toEqual([['a', 3], ['b', 2]]);
});
test('rows hold what was said and used, in documents and answers but not in questions', () => {
  const rows = rowsOf(videos, transcripts, [text('X [1 @ 1:00]')] as unknown as Content[], [text('Y [1 @ 1:00][2]'), { ...text('[3]'), role: 'user' }] as unknown as Message[]);
  expect(rows.map((r) => [r.words, r.language, r.cited])).toEqual([[3, 'English', 2], [2, 'English', 1], [0, '', 0]]);
  expect(rowsOf(videos, {}, [], [])[0].words).toBeNull();
});
test('remarks name what stands out, and nothing else', () => {
  const rows = rowsOf(videos, transcripts, [text('X [1][2]')] as unknown as Content[], []);
  expect(remarks(rows, 1, NOW)).toEqual(['2 of 3 videos come from One, so its view weighs most.', '1 video has no words to read, so AI knows little about it.', '1 video is never cited in what was written here.']);
  const fine = [video('a', 'One'), video('b', 'Two')];
  expect(remarks(rowsOf(fine, transcripts, [], []), 0, NOW)).toEqual([]);
  expect(remarks(rowsOf([video('a', 'One', 2020)], transcripts, [], []), 0, NOW)[0]).toContain('newest video is from 2020');
});
test('dots that would touch go on their own line', () => {
  expect(lanes([0, 0.01, 0.02, 0.5, 0.505], 0.025)).toEqual([0, 1, 2, 0, 1]);
});
