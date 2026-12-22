// How good is the check, after a change to lib/ai/check.ts? Replays what the referee already judged, so it costs a few cents.
//   npm run app:debug && npm run eval -- check       (after quality and reports have run once)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';
import type { Source } from '@/types';
import { checkCitations } from '@/lib/ai/check';
import { list } from '@/lib/ai/tasks';
import { backend } from '@/lib/backend';
import { citedClaims, toSources, type Claim } from '@/lib/citations';
import { DEFAULT_TEXT_MODEL } from '@/lib/models';
import { clock } from '@/lib/format';
import { connect, openApp, pool } from './app';
import { DATA, heard, REFEREE, some, type Grade, type Ruling } from './referee';

const MODEL = process.env.EVAL_MODELS?.split(',')[0] ?? DEFAULT_TEXT_MODEL;
const GOOD = Number(process.env.EVAL_GOOD ?? 60);

type Judged = Claim & { id: string; origin?: 'answer' | 'moved' | 'altered'; kind?: string; ruling?: Ruling };
interface Text { text: string; sources: Source[]; kind: string }
const load = <T>(file: string): T | null => (existsSync(join(DATA, file)) ? (JSON.parse(readFileSync(join(DATA, file), 'utf8')) as T) : null);

/** The other moments cited for the same words, right beside this one. */
function beside(c: Judged, texts: Text[]): Claim[] {
  for (const t of texts) {
    const all = citedClaims(t.text, t.sources);
    const at = all.findIndex((x) => x.videoId === c.videoId && x.seconds === c.seconds && x.text.replace(/\s+/g, ' ') === c.text.replace(/\s+/g, ' '));
    if (at < 0) continue;
    let [from, to] = [at, at];
    while (all[from - 1]?.text === all[at].text) from--;
    while (all[to + 1]?.text === all[at].text) to++;
    return all.slice(from, to + 1);
  }
  return [c];
}

it('measures the check', async () => {
  const slug = (m: string) => m.replace(/[^\w.-]+/g, '-');
  const answers = ['mistralai/mistral-5-flash', 'deepseek/deepseek-v4.1-flash-1214'].flatMap((m) => load<Text[]>(`answers-${slug(m)}.json`) ?? []);
  const long = [...(load<Text[]>('reports-mistralai-mistral-5-flash.json') ?? []), ...[0, 1].flatMap((n) => load<Text>(`research-${n}-mistralai-mistral-5-flash.json`) ?? [])];
  const items = load<Judged[]>('items.json')!.filter((c) => c.ruling);
  const reports = (load<Judged[]>('items-reports.json') ?? []).filter((c) => c.ruling);
  const by = (all: Judged[], origin: string, ...grades: Grade[]) => all.filter((c) => (c.origin ?? 'answer') === origin && grades.includes(c.ruling!.grade));
  const sets: Record<string, Judged[]> = {
    'moved': by(items, 'moved', 'no', 'partly'),
    'altered': by(items, 'altered', 'no', 'partly'),
    'weak in answers': by(items, 'answer', 'no', 'partly'),
    'weak in reports': by(reports, 'answer', 'no', 'partly'),
    'good in answers': some(by(items, 'answer', 'yes'), GOOD),
    'good in reports': some(by(reports, 'answer', 'yes'), GOOD),
  };

  const app = await openApp(join(DATA, 'mistralai-mistral-5-flash'));
  try {
    connect(app);
    await app.invoke('settings_set', { settings: { textModel: MODEL } });
    // Never from what an earlier version found.
    const store: Record<string, unknown> = {};
    backend.kept = async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])) as never;
    backend.keep = async (e) => { Object.assign(store, e); };
    const before = (await backend.usageSummary({})).cost;

    const work = Object.entries(sets).flatMap(([set, all]) => all.map((c) => ({ set, c, group: c.origin === 'moved' || c.origin === 'altered' ? [c] : beside(c, c.kind ? long : answers) })));
    const videos = await pool([...new Set(work.flatMap((w) => w.group.map((g) => g.videoId)))], 3, async (id) => (await backend.transcript(id)).video!);
    const sources = toSources(videos);
    const n = (id: string) => sources.findIndex((s) => s.videoId === id) + 1;
    const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
    const text = work.map((w) => clean(w.c.text) + ' ' + w.group.map((g) => `[${n(g.videoId)} @ ${clock(g.seconds)}]`).join('')).join('\n');
    const { verdicts } = await checkCitations(text, sources);
    let at = 0;
    const lines: string[] = [`${MODEL}`];
    const out = work.map((w) => {
      const mine = verdicts.slice(at, (at += w.group.length));
      return { ...w, mine, flagged: mine.some((v) => v && v.verdict !== 'yes'), open: mine.some((v) => !v) };
    });
    for (const set of Object.keys(sets)) {
      const all = out.filter((o) => o.set === set);
      const f = all.filter((o) => o.flagged).length;
      lines.push(`${set}: flags ${f}/${all.length} (${Math.round((f / all.length) * 100)}%)${all.some((o) => o.open) ? `, ${all.filter((o) => o.open).length} not checked` : ''}`);
    }
    // The referee judged one citation at a time. A sentence flagged here is judged once more, with everything it cites.
    const fair = load<Record<string, { missing: boolean; what: string }>>('sentences.json') ?? {};
    const doubtful = out.filter((o) => o.set.startsWith('good') && o.flagged && !fair[o.c.text]);
    if (doubtful.length && !process.env.EVAL_NO_REFEREE) {
      await app.invoke('settings_set', { settings: { textModel: REFEREE } });
      const transcripts = new Map((await pool([...new Set(doubtful.flatMap((o) => o.group.map((g) => g.videoId)))], 3, (id) => backend.transcript(id))).map((t) => [t.videoId, t]));
      const batches = Array.from({ length: Math.ceil(doubtful.length / 6) }, (_, i) => doubtful.slice(i * 6, i * 6 + 6));
      await pool(batches, 4, async (batch) => {
        const got = await list<{ i: number; missing: boolean; what: string }>('referee', `You are the referee in a test of citations. Each sentence cites one or more moments in videos. Decide whether it states a checkable fact (a number, a name, a cause, a comparison, a quotation, "all" or "only") that none of the passages says or implies, or that they contradict, and that would mislead someone relying on the sentence. The author's own conclusions, plain summaries and remarks on what the videos do not cover do not count. Transcripts are machine-made: allow for misheard words.

${batch.map((o, i) => `#${i}\nSentence: ${o.c.text}\n${o.group.map((g) => `Heard: ${heard(transcripts.get(g.videoId)!, g.seconds)}`).join('\n')}`).join('\n\n')}

Output JSON only: [ { "i": number, "missing": boolean, "what": "at most 15 words" } ]`, (x) => typeof x.i === 'number' && typeof x.missing === 'boolean', { maxTokens: 4000 });
        for (const g of got) if (batch[g.i]) fair[batch[g.i].c.text] = { missing: g.missing, what: g.what };
      });
      writeFileSync(join(DATA, 'sentences.json'), JSON.stringify(fair, null, 1));
    }
    const goods = out.filter((o) => o.set.startsWith('good'));
    const wrong = goods.filter((o) => o.flagged && fair[o.c.text]?.missing === false);
    lines.push(`good, flagged: ${goods.filter((o) => o.flagged).length}, of which rightly ${goods.filter((o) => o.flagged && fair[o.c.text]?.missing).length}. False alarms ${wrong.length}/${goods.length} (${Math.round((wrong.length / goods.length) * 100)}%)`);
    lines.push(`cost $${((await backend.usageSummary({})).cost - before).toFixed(4)} for ${verdicts.length} citations`);
    console.log(lines.join('\n'));
    writeFileSync(join(DATA, `check-${slug(MODEL)}.json`), JSON.stringify(out.map((o) => ({ set: o.set, id: o.c.id, text: o.c.text, group: o.group.map((g) => [g.videoId, g.seconds]), flagged: o.flagged, verdicts: o.mine, ruling: o.c.ruling, sentence: fair[o.c.text] })), null, 1));
  } finally {
    await app.close();
  }
});
