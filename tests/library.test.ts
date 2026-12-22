import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Hit, Transcript, Video } from '@/types';
import { Budget, OverBudget, worstCost } from '@/lib/ai/budget';
import { checkCitations, excerpt } from '@/lib/ai/check';
import { around } from '@/lib/ai/highlights';
import { neighbour, nextStop, tidyMoments } from '@/lib/ai/moments';
import { runResearch, videosFor, type Progress } from '@/lib/ai/research';
import { findPassages, fuse, videosOf } from '@/lib/ai/retrieve';
import { passageBlock, withMarkers } from '@/lib/ai/sources';
import { backend, BackendError, type TextRequest } from '@/lib/backend';
import { isListLink } from '@/components/SearchBox';

const video = (id: string): Video => ({ id, title: `Title ${id}`, description: 'd', thumbnail: '', channelName: id, channelId: id, duration: '20:00', viewCount: 1, url: '' });
const transcript = (videoId: string, n = 240): Transcript => ({ videoId, language: 'en', auto: true, video: null, segments: Array.from({ length: n }, (_, i) => ({ text: `line${i}`, start: i * 5, duration: 5 })) });
const hit = (videoId: string, start: number, text = 'some \u0002words\u0003'): Hit => ({ videoId, start, text, video: video(videoId) });
const reply = (text: string, cost = 0.001) => ({ text, model: 'm', cost, truncated: false, cancelled: false });
const PRICE = { promptPrice: 1e-7, completionPrice: 4e-7 };
const ask = (n = 300, maxTokens = 1000): TextRequest => ({ feature: 'f', maxTokens, messages: [{ role: 'user', content: 'x'.repeat(n) }] });

afterEach(() => { vi.restoreAllMocks(); });

describe('budget', () => {
  it('counts bytes, so other alphabets are not underestimated', () => {
    expect(worstCost(ask(300, 1000), PRICE)).toBeCloseTo(100 * 1e-7 + 1000 * 4e-7);
    expect(worstCost({ messages: [{ role: 'user', content: '漢'.repeat(300) }], maxTokens: 0 }, PRICE)).toBeCloseTo(300 * 1e-7);
  });
  it('counts running calls at their worst and refuses what might not fit', async () => {
    let finish!: () => void;
    const generate = vi.spyOn(backend, 'generate').mockImplementation(() => new Promise((r) => { finish = () => r(reply('', 0.0001)); }));
    const b = new Budget(0.0006, PRICE);
    const first = b.generate(ask());
    await expect(b.generate(ask())).rejects.toBeInstanceOf(OverBudget);
    finish();
    await first;
    expect(b.spent).toBeCloseTo(0.0001);
    void b.generate(ask());
    expect(generate).toHaveBeenCalledTimes(2);
  });
  it('charges an interrupted call at its worst, a refused one nothing', async () => {
    const b = new Budget(1, PRICE);
    vi.spyOn(backend, 'generate').mockRejectedValueOnce(new BackendError('rate_limited', 'busy')).mockRejectedValueOnce(new BackendError('cut', 'lost'));
    await expect(b.generate(ask())).rejects.toThrow('busy');
    expect(b.spent).toBe(0);
    await expect(b.generate(ask())).rejects.toThrow('lost');
    expect(b.spent).toBeCloseTo(worstCost(ask(), PRICE));
  });
});

describe('passages', () => {
  it('prefers what several searches found, within limits per video and in total', () => {
    const got = fuse([[hit('a', 0), hit('a', 30), hit('b', 0)], [hit('b', 0)]], 1000, 1);
    expect(got.map((h) => `${h.videoId}${h.start}`)).toEqual(['b0', 'a0']);
    expect(got[0].text).toBe('some words');
    expect(fuse([[hit('a', 0), hit('b', 0)]], 15, 5)).toHaveLength(1);
  });
  it('still searches when the extra terms fail', async () => {
    vi.spyOn(backend, 'generate').mockRejectedValue(new BackendError('no_credit', 'x'));
    const search = vi.spyOn(backend, 'searchLibrary').mockResolvedValue([hit('a', 0)]);
    expect(videosOf(await findPassages('why?', { maxChars: 1000 })).map((v) => v.id)).toEqual(['a']);
    expect(search).toHaveBeenCalledTimes(1);
  });
  it('keeps the numbers of the full list and the order of the video', () => {
    expect(passageBlock([video('a'), video('b')], [hit('b', 60), hit('b', 30)], 3)).toBe('[4] "Title b" by b (20:00)\n(0:30) some words\n(1:00) some words');
  });
  it('a shortened transcript still reaches the end', () => {
    const text = withMarkers(transcript('a').segments, 600);
    expect(text).toContain('(0:00)');
    expect(text).toMatch(/\(1[5-9]:\d\d\)/);
    expect(text.length).toBeLessThan(720);
  });
});

describe('citation checks', () => {
  const sources = [{ videoId: 'a', title: 'A', channelName: 'a', thumbnail: '', duration: '20:00', url: '' }];
  const store: Record<string, unknown> = {};
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    vi.spyOn(backend, 'kept').mockImplementation(async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])) as never);
    vi.spyOn(backend, 'keep').mockImplementation(async (e) => { Object.assign(store, e); });
    vi.spyOn(backend, 'transcript').mockImplementation(async (id) => transcript(id));
  });
  it('shows the model what is said there, and pays only for what changed', async () => {
    const generate = vi.spyOn(backend, 'generate')
      .mockResolvedValueOnce(reply('[{"i":0,"passages":["yes"],"missing":""},{"i":1,"passages":["no"],"missing":"off"},{"i":7,"passages":["no"],"missing":"?"}]'))
      .mockResolvedValueOnce(reply('[{"i":0,"passages":["partly"],"missing":"more"}]'));
    const first = await checkCitations('The first claim of the text [1 @ 1:00].\nThe second claim of the text [1 @ 2:00].', sources);
    expect(first.verdicts.map((v) => v?.verdict)).toEqual(['yes', 'no']);
    expect(generate.mock.calls[0][0].messages[0].content).toContain('Passage 1, from "A" by a: line8 line9 line10');
    const next = await checkCitations('The first claim of the text [1 @ 1:00].\nA brand new claim of the text [1 @ 3:00].', sources);
    expect(next.verdicts.map((v) => v?.verdict)).toEqual(['yes', 'partly']);
    expect(generate.mock.calls[1][0].messages[0].content).not.toContain('first claim');
  });
  it('keeps what one request found when another fails', async () => {
    vi.spyOn(backend, 'transcript').mockResolvedValue(transcript('a'));
    const text = Array.from({ length: 12 }, (_, i) => `Statement number ${i} of the document [1 @ ${i + 1}:00].`).join('\n');
    const generate = vi.spyOn(backend, 'generate').mockImplementation(async (r) => {
      if (r.messages[0].content.includes('number 11')) throw new BackendError('empty', 'The model returned nothing.');
      return reply(JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ i, passages: ['yes'], missing: '' }))));
    });
    expect((await checkCitations(text, sources)).verdicts.map((v) => v?.verdict ?? null)).toEqual([...Array(10).fill('yes'), null, null]);
    expect(generate).toHaveBeenCalledTimes(2);
    // Asked again, only the rest is sent. When nothing at all worked, the reason is told.
    await expect(checkCitations(text, sources)).rejects.toThrow('returned nothing');
    expect(generate).toHaveBeenCalledTimes(3);
  });
  it('judges citations side by side together, and marks a sentence once when it claims more than all of them say', async () => {
    const generate = vi.spyOn(backend, 'generate').mockResolvedValue(reply('[{"i":0,"passages":["yes","yes"],"missing":"the 40 percent"},{"i":1,"passages":["partly"],"missing":""},{"i":2,"passages":["yes","no"],"missing":""}]'));
    const text = 'Sleep loss cuts memory by 40 percent [1 @ 1:00][1 @ 5:00]. It is a matter of taste how to say it [1 @ 7:00]. Naps are said to help as well [1 @ 9:00][1 @ 11:00].';
    const { verdicts } = await checkCitations(text, sources);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(verdicts.map((v) => v?.verdict)).toEqual(['yes', 'partly', 'yes', 'yes', 'no']);
    expect(verdicts[1]?.reason).toBe('Not said there: the 40 percent');
  });
  it('does not call something missing when one of the passages could not be read', async () => {
    vi.spyOn(backend, 'transcript').mockImplementation(async (id) => { if (id === 'b') throw new Error('gone'); return transcript(id); });
    vi.spyOn(backend, 'generate').mockResolvedValue(reply('[{"i":0,"passages":["yes"],"missing":"half of it"}]'));
    const two = [...sources, { ...sources[0], videoId: 'b', title: 'B' }];
    expect((await checkCitations('The first claim of the text [1 @ 1:00][2 @ 1:00].', two)).verdicts.map((v) => v?.verdict ?? null)).toEqual(['yes', null]);
  });
  it('leaves a claim open when its transcript cannot be read', async () => {
    vi.spyOn(backend, 'transcript').mockRejectedValue(new Error('gone'));
    const generate = vi.spyOn(backend, 'generate');
    expect((await checkCitations('The first claim of the text [1 @ 1:00].', sources)).verdicts).toEqual([null]);
    expect(generate).not.toHaveBeenCalled();
  });
  it('looks a little before and well after the mark', () => expect(excerpt(transcript('a'), 60).split(' ')).toEqual(Array.from({ length: 22 }, (_, i) => `line${i + 8}`)));
});

describe('key moments', () => {
  const t = transcript('a');
  it('are put in order, kept apart and inside the video', () => {
    const got = tidyMoments([
      { start: '10:02', end: '11:00', title: ' B ' }, { start: '1:00', end: '2:00', title: 'A' }, { start: '1:50', end: '3:00', title: 'Overlaps' }, { start: '30:00', end: '31:00', title: 'Invented' }, { start: '19:50', end: '25:00', title: 'End' },
    ], t);
    expect(got).toEqual([{ title: 'A', start: 60, end: 120 }, { title: 'Overlaps', start: 120, end: 180 }, { title: 'B', start: 600, end: 660 }, { title: 'End', start: 1190, end: 1200 }]);
  });
  it('playing only them jumps the gaps and stops after the last', () => {
    const m = [{ title: '', start: 60, end: 120 }, { title: '', start: 600, end: 660 }];
    expect([0, 59.5, 60, 119, 120, 610, 660].map((at) => nextStop(m, at))).toEqual([60, null, null, null, 600, null, 'end']);
    expect([-1, 60, 600].map((at) => neighbour(m, at, 1))).toEqual([60, 600, undefined]);
    // Like a music player: back to the start of this one, or the one before when it has only just begun.
    expect([61, 90, 602, 610].map((at) => neighbour(m, at, -1))).toEqual([undefined, 60, 60, 600]);
  });
});

it('writing from highlights keeps only what is said around them', () => {
  expect(around(transcript('a'), [300]).segments.map((s) => s.start)).toEqual(Array.from({ length: 12 }, (_, i) => 270 + i * 5));
});

it.each([
  ['@veritasium', true], ['https://www.youtube.com/@veritasium/videos', true], ['youtube.com/playlist?list=PL1', true], ['https://youtube.com/channel/UC1', true],
  ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1', false], ['https://youtu.be/dQw4w9WgXcQ', false], ['how to @ people', false], ['bread', false],
])('%s is a list: %s', (text, list) => expect(isListLink(text)).toBe(list));

describe('research', () => {
  /** A stand-in for YouTube and the model. Each search brings eight new videos. */
  const world = (over: (r: TextRequest) => ReturnType<typeof reply> | Error | undefined = () => undefined) => {
    let searches = 0;
    const requests: TextRequest[] = [];
    vi.spyOn(backend, 'searchLibrary').mockResolvedValue([]);
    vi.spyOn(backend, 'search').mockImplementation(async () => { const s = searches++; return Array.from({ length: 8 }, (_, i) => video(`s${s}v${i}`)); });
    vi.spyOn(backend, 'transcript').mockImplementation(async (id) => transcript(id));
    vi.spyOn(backend, 'kept').mockResolvedValue({});
    vi.spyOn(backend, 'keep').mockResolvedValue();
    vi.spyOn(backend, 'generate').mockImplementation(async (r) => {
      requests.push(r);
      const special = over(r);
      if (special instanceof Error) throw special;
      // As dear as it can be: the budget has to hold even then.
      return special ?? reply(({
        'research planning': '[{"query":"one","reason":"a"},{"query":"two","reason":"b"}]',
        'video selection': JSON.stringify([...r.messages[0].content.matchAll(/"id":"([^"]+)"/g)].map((m) => ({ videoId: m[1], relevanceScore: 90, qualityScore: 90, reasoning: 'x', isRecommended: true }))),
        'research reading': '[{"at":"1:00","point":"A finding"},{"at":"59:00","point":"Out of range"}]',
        'research report': '# Report\n\nA finding that matters here [1 @ 1:00].',
        'citation check': '[{"i":0,"verdict":"yes","reason":""}]',
      } as Record<string, string>)[r.feature], worstCost(r, PRICE));
    });
    return requests;
  };
  const run = (limit: number, over: { signal?: AbortSignal; enough?: AbortSignal; onProgress?: (p: Progress) => void } = {}) =>
    runResearch({ question: 'Why?', limit, price: PRICE, modelContext: 1e6, settings: {}, projectId: 'p', signal: new AbortController().signal, enough: new AbortController().signal, onProgress: () => {}, ...over });

  it('goes back for the gaps, reads at most 30 videos and cites them', async () => {
    const requests = world();
    const r = await run(1);
    expect(r!.videos).toHaveLength(30);
    expect(r!.sources).toHaveLength(30);
    expect(requests.filter((q) => q.feature === 'research planning')).toHaveLength(3);
    expect(requests.find((q) => q.feature === 'research report')!.messages[0].content).not.toContain('Out of range');
    expect(requests.every((q) => q.projectId === 'p')).toBe(true);
  });
  it.each([0.03, 0.05, 0.1])('never spends more than $%s, and still writes the report', async (limit) => {
    world();
    const r = await run(limit);
    expect(r!.text).toContain('# Report');
    expect(r!.spent).toBeLessThanOrEqual(limit);
    expect(r!.videos.length).toBeGreaterThanOrEqual(videosFor(limit, PRICE) ? 1 : 0);
  });
  it('refuses a budget that cannot pay for a report', async () => {
    const requests = world();
    await expect(run(0.005)).rejects.toThrow('too small');
    expect(requests).toHaveLength(0);
  });
  it('stops looking when nothing is missing', async () => {
    let n = 0;
    const requests = world((r) => (r.feature === 'research planning' && n++ ? reply('[]') : undefined));
    const steps: string[] = [];
    await run(1, { onProgress: (p) => { steps.splice(0, steps.length, ...p.steps); } });
    expect(requests.filter((q) => q.feature === 'research planning')).toHaveLength(2);
    expect(steps).toContain('Nothing important is missing');
  });
  it('writes early on request, and gives up on request', async () => {
    const enough = new AbortController();
    const requests = world();
    const r = await run(1, { enough: enough.signal, onProgress: (p) => { if (p.videos.some((v) => v.state === 'read')) enough.abort(); } });
    expect(r!.text).toContain('# Report');
    expect(requests.filter((q) => q.feature === 'research planning')).toHaveLength(1);
    const stop = new AbortController();
    expect(await run(1, { signal: stop.signal, onProgress: (p) => { if (p.videos.length) stop.abort(); } })).toBeNull();
  });
  it('says so when no video helps', async () => {
    world((r) => (r.feature === 'research reading' ? reply('[]') : undefined));
    await expect(run(1)).rejects.toThrow('None of the videos');
  });
});
