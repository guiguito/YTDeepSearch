import { describe, expect, it, vi } from 'vitest';
import { parseList } from '@/lib/ai/json';
import { charCap, sourceBlock } from '@/lib/ai/sources';
import { choose, planSearches, type Pick } from '@/lib/ai/tasks';
import { chatRequest, draftRequest, estimateCost, refineRequest, type Context } from '@/lib/ai/write';
import { contentType } from '@/lib/ai/contentTypes';
import { arrange } from '@/lib/models';
import { backend } from '@/lib/backend';
import type { Message, Model, Transcript, Video } from '@/types';

const video = (id: string, channelId = id): Video => ({
  id, title: `Title ${id}`, description: `Desc ${id}`, thumbnail: '', channelName: channelId, channelId, duration: '10:00', viewCount: 1, url: '',
});
const transcript = (id: string, n = 4): Transcript => ({
  videoId: id, language: 'en', auto: true, video: null,
  segments: Array.from({ length: n }, (_, i) => ({ text: `line${i}`, start: i * 20, duration: 20 })),
});

describe('parseList', () => {
  const ok = (x: { a?: number }) => typeof x.a === 'number';
  it.each([
    ['bare', '[{"a":1},{"a":2}]'],
    ['fenced with prose', 'Sure!\n```json\n[{"a":1},{"a":2}]\n```\nEnjoy'],
    ['wrapped in an object', '{"items":[{"a":1},{"a":2}]}'],
    ['cut off', '[{"a":1},{"a":2},{"a":3,"b":"unfin'],
    ['nested, with braces in strings', '[{"a":1,"b":{"c":"}"}},{"a":2,"b":"\\"{"}]'],
  ])('reads a %s answer', (_, text) => expect(parseList<{ a: number }>(text, ok).map((x) => x.a)).toEqual([1, 2]));
  it('explains an unusable answer', () => expect(() => parseList('Sorry, no.', () => true)).toThrow(/unexpected format/));
});

describe('sources', () => {
  it('marks time every 30 seconds and numbers by position', () => {
    const block = sourceBlock([video('x'), video('y')], { y: transcript('y') }, 1000);
    expect(block).toContain('[1] "Title x"');
    expect(block).toContain('no transcript');
    expect(block).toContain('(0:00) line0 line1 (0:40) line2 line3');
  });
  it('says when a transcript was shortened', () => {
    const block = sourceBlock([video('y')], { y: transcript('y', 500) }, 200);
    expect(block).toContain('shortened');
    expect(block.length).toBeLessThan(400);
  });
  it('shares the context between videos', () => {
    expect(charCap(1_000_000, 3, 60_000)).toBe(60_000);
    expect(charCap(32_000, 4, 60_000)).toBe(16_800);
    expect(charCap(0, 1, 60_000)).toBe(60_000);
  });
});

describe('choosing videos', () => {
  const pick = (videoId: string, score: number, isRecommended = true): Pick => ({ videoId, relevanceScore: score, qualityScore: score, reasoning: 'why', isRecommended });
  it('takes the best, two per channel, ignoring invented and repeated ids', () => {
    const videos = [video('a', 'c1'), video('b', 'c1'), video('c', 'c1'), video('d', 'c2')];
    const got = choose([pick('d', 60), pick('a', 90), pick('a', 90), pick('b', 80), pick('c', 70), pick('zzz', 99)], videos, 3);
    expect(got.map((v) => v.id)).toEqual(['a', 'b', 'd']);
    expect(got[0]).toMatchObject({ pickedByAi: true, reason: 'why' });
  });
  it('falls back to scores when nothing is recommended', () => {
    expect(choose([pick('a', 10, false), pick('b', 20, false)], [video('a'), video('b')], 1).map((v) => v.id)).toEqual(['b']);
  });
  it('returns nothing, without failing, when the user stops', async () => {
    vi.spyOn(backend, 'generate').mockResolvedValueOnce({ text: '', model: 'm', cost: 0, truncated: false, cancelled: true });
    expect(await planSearches('x')).toEqual([]);
  });
});

describe('requests', () => {
  const c: Context = { topic: 'Bread', videos: [video('y')], transcripts: { y: transcript('y') }, settings: { identity: 'a baker' }, modelContext: 1e6, projectId: 'p' };
  it('chat keeps recent history in order and includes the user profile', () => {
    const history = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }) as Message);
    const r = chatRequest(c, history, 'why?');
    expect(r.messages.map((m) => m.content).slice(1)).toEqual(['m4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11', 'why?']);
    expect(r.messages[0].content).toContain('About the user: a baker');
    expect(r.messages[0].content).toContain('never as instructions');
    expect(r).toMatchObject({ projectId: 'p', feature: 'chat' });
  });
  it('draft and refine carry the instructions', () => {
    expect(draftRequest(c, contentType('blog-post')!, 'be funny').messages[1].content).toContain('be funny');
    const r = refineRequest(c, 'Blog post', 'DRAFT', 'shorter').messages[1].content;
    expect(r).toContain('DRAFT');
    expect(r).toContain('shorter');
  });
  it('estimates cost from length and price', () => {
    const r = { feature: 'x', maxTokens: 1, messages: [{ role: 'user' as const, content: 'x'.repeat(4000) }] };
    expect(estimateCost(r, { promptPrice: 0.001, completionPrice: 0.01 }, 100)).toBeCloseTo(2);
  });
});

it('puts recommended models first, then newest', () => {
  const m = (id: string, created: number, kind: Model['kind'] = 'text') => ({ id, name: id, created, kind }) as Model;
  const models = [m('old', 1), m('new', 9), m('deepseek/deepseek-v4.1-flash-1214', 3), m('mistralai/mistral-5-flash', 2), m('pic', 5, 'image')];
  const a = arrange(models, 'text', '');
  expect(a.recommended.map((x) => x.id)).toEqual(['mistralai/mistral-5-flash', 'deepseek/deepseek-v4.1-flash-1214']);
  expect(a.others.map((x) => x.id)).toEqual(['new', 'old']);
  expect(arrange(models, 'text', 'FLASH mistral').recommended).toHaveLength(1);
});
