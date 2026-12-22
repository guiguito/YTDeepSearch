// How often a citation holds up, and how well the app's own check finds the ones that do not.
// Every answer and check comes from the code the app runs. A stronger, unrelated model is the referee.
//   npm run app:debug && npm run eval
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, it } from 'vitest';
import type { Source, Transcript, Video } from '@/types';
import { checkCitations } from '@/lib/ai/check';
import { findPassages, libraryRequest, videosOf } from '@/lib/ai/retrieve';
import { passageBlock } from '@/lib/ai/sources';
import { list } from '@/lib/ai/tasks';
import { chatRequest, tooLongToChat, type Context } from '@/lib/ai/write';
import { backend } from '@/lib/backend';
import { citedClaims, onlyCited, toSources, type Claim } from '@/lib/citations';
import { clock } from '@/lib/format';
import { sleep } from '../e2e/native/app.mjs';
import { openApp, pool, connect, type Invoke } from './app';
import questions from './questions.json';

const WRITERS = (process.env.EVAL_MODELS ?? 'mistralai/mistral-5-flash,deepseek/deepseek-v4.1-flash-1214').split(',');
const REFEREE = process.env.EVAL_REFEREE ?? 'anthropic/claude-sonnet-5.6';
const PER_ANSWER = 5;
const SPOILED = 40;

const DATA = join(import.meta.dirname, '.data');
mkdirSync(DATA, { recursive: true });
/** Paid work is kept, so a run that stops half-way goes on from there. Delete eval/.data to start over. */
async function once<T>(name: string, work: () => Promise<T>): Promise<T> {
  const file = join(DATA, `${name.replace(/[^\w.-]+/g, '-')}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as T;
  const out = await work();
  writeFileSync(file, JSON.stringify(out, null, 1));
  return out;
}

type App = { invoke: Invoke; close: () => Promise<void> };
type Kind = 'project' | 'library' | 'unanswerable';
interface Answer { model: string; kind: Kind; question: string; text: string; sources: Source[]; cost: number }
interface Item extends Claim { id: string; model: string; origin: 'answer' | 'moved' | 'altered' }
type Grade = 'yes' | 'partly' | 'no';
interface Ruling { grade: Grade; reason: string }

const apps: App[] = [];
afterAll(() => Promise.all(apps.map((a) => a.close())));

/** Two apps started together would fight over the same debug port. */
async function open(name: string): Promise<App> {
  if (apps.length) await sleep(6000);
  const app = await openApp(join(DATA, name));
  apps.push(app);
  return app;
}
const withModel = (app: App, textModel: string) => app.invoke('settings_set', { settings: { textModel } });

async function answer(model: string, kind: Kind, question: string, c?: Context): Promise<Answer> {
  const generate = backend.generate;
  let hits;
  if (kind === 'project' && c) {
    // As in lib/workspace.tsx.
    hits = tooLongToChat(c) ? await findPassages(question, { videos: c.videos, maxChars: 40_000 }) : undefined;
    const r = await generate(chatRequest(c, [], question, hits && passageBlock(c.videos, hits)));
    return { model, kind, question, text: r.text, sources: toSources(c.videos), cost: r.cost };
  }
  // As in lib/jobs.tsx.
  hits = await findPassages(question, { maxChars: 60_000 });
  const videos = videosOf(hits);
  const r = await generate(libraryRequest(question, videos, hits, {}));
  return { model, kind, question, ...onlyCited(r.text, toSources(videos)), cost: r.cost };
}

/** Evenly spread, so long answers do not outweigh short ones. */
const some = <T>(all: T[], n: number) => (all.length <= n ? all : Array.from({ length: n }, (_, i) => all[Math.floor((i * all.length) / n)]));
/** The same "random" choice every run. */
const seeded = (s: string) => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);

const heard = (t: Transcript, seconds: number, before = 30, after = 90) =>
  t.segments.filter((s) => s.start + s.duration > seconds - before && s.start < seconds + after).map((s) => s.text).join(' ');

async function rule(items: Item[], transcripts: Map<string, Transcript>): Promise<Record<string, Ruling>> {
  const batches = Array.from({ length: Math.ceil(items.length / 10) }, (_, i) => items.slice(i * 10, i * 10 + 10));
  const all = await pool(batches, 5, async (batch) => {
    const prompt = `You are the referee in a test of citations. A sentence cites a moment in a video. A reader clicks and hears what follows. Decide, strictly and only from the words heard, whether they back up the sentence. Transcripts are machine-made: allow for misheard words.

${batch.map((c, i) => `#${i}\nSentence: ${c.text}\nHeard from ${clock(Math.max(0, c.seconds - 30))}: ${heard(transcripts.get(c.videoId)!, c.seconds)}`).join('\n\n')}

grade:
- "yes": a careful reader would accept this passage as the source. When a sentence makes several points with several citations, the passage has to back up at least one of them clearly and contradict none.
- "partly": related, but the sentence adds, exaggerates or changes a fact.
- "no": the passage does not back it up, or says otherwise.
reason: at most 20 words.

Output JSON only: [ { "i": number, "grade": "yes" | "partly" | "no", "reason": string } ]`;
    const got = await list<Ruling & { i: number }>('referee', prompt, (x) => typeof x.i === 'number' && ['yes', 'partly', 'no'].includes(x.grade ?? ''), { maxTokens: 4000 });
    return got.flatMap((g) => (batch[g.i] ? [[batch[g.i].id, { grade: g.grade, reason: g.reason }] as const] : []));
  });
  return Object.fromEntries(all.flat());
}

/** What the app's own check says about these sentences. */
async function check(items: Item[], sources: Source[]): Promise<Record<string, Grade>> {
  const n = (id: string) => sources.findIndex((s) => s.videoId === id) + 1;
  // One per line, so each is read back as one claim.
  const parts = Array.from({ length: Math.ceil(items.length / 100) }, (_, i) => items.slice(i * 100, i * 100 + 100));
  const out: Record<string, Grade> = {};
  for (const part of parts) {
    const text = part.map((c) => `${c.text} [${n(c.videoId)} @ ${clock(c.seconds)}]`).join('\n');
    const claims = citedClaims(text, sources);
    if (claims.length !== part.length || claims.some((c, i) => c.videoId !== part[i].videoId || c.seconds !== part[i].seconds)) throw new Error('The sentences were not read back as they were written');
    const { verdicts } = await checkCitations(text, sources);
    verdicts.forEach((v, i) => { if (v) out[part[i].id] = v.verdict; });
  }
  return out;
}

const percent = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}% (${n}/${of})` : 'none');

it('measures citations and the check', async () => {
  // Transcripts are fetched once and shared.
  const first = await open(WRITERS[0].replace(/\W+/g, '-'));
  connect(first);
  const ids = questions.topics.flatMap((t) => t.videos);
  const read = await pool(ids, 3, (id) => backend.transcript(id));
  const transcripts = new Map(read.map((t) => [t.videoId, t]));
  const videoOf = (id: string): Video => transcripts.get(id)!.video!;
  const everything = toSources(ids.map(videoOf));

  // --- answers ---
  const answers: Answer[] = [];
  const checkers: Record<string, App> = { [WRITERS[0]]: first };
  for (const model of WRITERS) {
    const app = (checkers[model] ??= await (async () => {
      const other = await open(model.replace(/\W+/g, '-'));
      connect(other);
      await pool(ids, 3, (id) => backend.transcript(id));
      return other;
    })());
    connect(app);
    await withModel(app, model);
    const context = (await backend.models()).find((m) => m.id === model)!.context;
    const work: (() => Promise<Answer>)[] = questions.topics.flatMap((t) => [
      ...t.project.map((q) => () => answer(model, 'project', q, { topic: t.topic, videos: t.videos.map(videoOf), transcripts: Object.fromEntries(t.videos.map((v) => [v, transcripts.get(v)])), settings: {}, modelContext: context, projectId: null })),
      ...t.library.map((q) => () => answer(model, 'library', q)),
    ]);
    work.push(...questions.unanswerable.map((q) => () => answer(model, 'unanswerable', q)));
    answers.push(...(await once(`answers ${model}`, () => pool(work, 6, (w) => w()))));
  }

  // --- the referee ---
  const real: Item[] = answers.filter((a) => a.kind !== 'unanswerable').flatMap((a, n) =>
    some(citedClaims(a.text, a.sources).filter((c) => c.text.length >= 25 && transcripts.has(c.videoId)), PER_ANSWER).map((c, i) => ({ ...c, id: `${n}.${i}`, model: a.model, origin: 'answer' as const })));
  connect(first);
  await withModel(first, REFEREE);
  const rulings = await once('rulings', () => rule(real, transcripts));

  // --- citations spoiled on purpose, from those that were right ---
  const right = real.filter((c) => rulings[c.id]?.grade === 'yes').sort((a, b) => seeded(a.id + a.text) - seeded(b.id + b.text));
  const moved: Item[] = right.slice(0, SPOILED).flatMap((c) => {
    const far = transcripts.get(c.videoId)!.segments.filter((s) => Math.abs(s.start - c.seconds) > 150);
    return far.length ? [{ ...c, id: `m${c.id}`, origin: 'moved' as const, seconds: Math.floor(far[seeded(c.text) % far.length].start) }] : [];
  });
  const altered = await once('altered', async () => {
    const from = right.slice(SPOILED, SPOILED * 2);
    const batches = Array.from({ length: Math.ceil(from.length / 10) }, (_, i) => from.slice(i * 10, i * 10 + 10));
    return (await pool(batches, 4, async (batch) => {
      const got = await list<{ i: number; text: string }>('spoiling', `Each sentence is backed up by the passage. Rewrite it so that the passage now contradicts it: change one fact (a number, a cause, who, when, more or less, yes or no). Keep the language, length and tone, so that only someone who checks would notice.

${batch.map((c, i) => `#${i}\nSentence: ${c.text}\nPassage: ${heard(transcripts.get(c.videoId)!, c.seconds)}`).join('\n\n')}

Output JSON only: [ { "i": number, "text": string } ]`, (x) => typeof x.i === 'number' && typeof x.text === 'string', { maxTokens: 5000 });
      return got.flatMap((g): Item[] => (batch[g.i] ? [{ ...batch[g.i], id: `a${batch[g.i].id}`, origin: 'altered', text: g.text.replace(/[[\]*_#>|`\n]+/g, ' ').replace(/\s+/g, ' ').trim() }] : []));
    })).flat();
  });
  // A sentence can be true elsewhere in the video too, or be altered badly: only those the referee rejects count.
  const spoiled = [...moved, ...altered];
  const wrong = await once('rulings spoiled', () => rule(spoiled, transcripts));

  // --- the check of the app ---
  const items = [...real.map((c) => ({ ...c, text: c.text.replace(/\s+/g, ' ') })), ...spoiled];
  const checks: Record<string, Record<string, Grade>> = {};
  for (const model of WRITERS) {
    connect(checkers[model]);
    await withModel(checkers[model], model);
    checks[model] = await once(`checks ${model}`, () => check(items, everything));
  }

  // --- the report ---
  const lines: string[] = [];
  const say = (s: string) => { lines.push(s); console.log(s); };
  for (const model of WRITERS) {
    const mine = real.filter((c) => c.model === model && rulings[c.id]);
    const of = (g: Grade) => mine.filter((c) => rulings[c.id].grade === g).length;
    const a = answers.filter((x) => x.model === model);
    say(`\n## ${model}`);
    say(`citations: holds up ${percent(of('yes'), mine.length)}, partly ${percent(of('partly'), mine.length)}, no ${percent(of('no'), mine.length)}`);
    const caught = (g: Grade | undefined) => g === 'no' || g === 'partly';
    const good = [...real.filter((c) => rulings[c.id]?.grade === 'yes')].filter((c) => checks[model][c.id]);
    say(`check: false alarms ${percent(good.filter((c) => caught(checks[model][c.id])).length, good.length)}`);
    for (const origin of ['moved', 'altered'] as const) {
      const bad = spoiled.filter((c) => c.origin === origin && wrong[c.id] && wrong[c.id].grade !== 'yes' && checks[model][c.id]);
      say(`check: finds ${origin} ${percent(bad.filter((c) => caught(checks[model][c.id])).length, bad.length)}`);
    }
    const weak = real.filter((c) => rulings[c.id] && rulings[c.id].grade !== 'yes' && checks[model][c.id]);
    say(`check: finds weak ones models wrote themselves ${percent(weak.filter((c) => caught(checks[model][c.id])).length, weak.length)}`);
    say(`cost per answer $${(a.reduce((n, x) => n + x.cost, 0) / a.length).toFixed(5)}`);
  }
  const spent = await Promise.all(Object.values(checkers).map(async (app) => { connect(app); return (await backend.usageSummary({})).cost; }));
  say(`\nspent in all $${spent.reduce((n, c) => n + c, 0).toFixed(3)}`);
  writeFileSync(join(DATA, 'report.txt'), lines.join('\n'));
  writeFileSync(join(DATA, 'items.json'), JSON.stringify([...items].map((c) => ({ ...c, ruling: rulings[c.id] ?? wrong[c.id], checks: Object.fromEntries(WRITERS.map((m) => [m, checks[m][c.id]])), heard: heard(transcripts.get(c.videoId)!, c.seconds) })), null, 1));
});
