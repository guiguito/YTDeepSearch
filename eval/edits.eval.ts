// Changing one passage, and turning a report into another format: is what comes out usable, and do its citations hold up?
//   npm run app:debug && npm run eval -- reports && npm run eval -- edits
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';
import type { Content, Source } from '@/types';
import { contentType } from '@/lib/ai/contentTypes';
import { convertRequest, linesOf, passageRequest, PASSAGE_PRESETS, unfenced, type Lines } from '@/lib/ai/edit';
import { backend } from '@/lib/backend';
import { citedClaims, plain } from '@/lib/citations';
import { DEFAULT_TEXT_MODEL } from '@/lib/models';
import { connect, openApp, pool } from './app';
import { DATA, once, REFEREE, rule, some } from './referee';

const MODEL = process.env.EVAL_MODELS?.split(',')[0] ?? DEFAULT_TEXT_MODEL;
const CHANGES = [...PASSAGE_PRESETS, { label: 'Own words', change: 'Turn this into a warning a beginner will remember.' }];
const FORMATS = ['linkedin-post', 'twitter-thread', 'executive-summary'];

interface Out { doc: number; what: string; before: string; after: string; cost: number; seconds: number; cut: boolean }

/** Paragraphs and list items with a citation, spread over the document. */
function passages(text: string, n: number): Lines[] {
  const lines = text.split('\n');
  return some(lines.flatMap((l, i) => (/@ \d/.test(l) && l.length > 120 && !l.startsWith('|') && !l.startsWith('#') ? [{ from: i + 1, to: i + 1 }] : [])), n);
}
const stamps = (s: string): string[] => s.match(/\[[\d, ]+(?: @ [\d:]+)?\]/g) ?? [];
const marker = (s: string) => /^\s*([-*+]|\d+\.)?/.exec(s)![1] ?? '';

it('measures passage edits and conversions', async () => {
  const file = join(DATA, `reports-${MODEL.replace(/[^\w.-]+/g, '-')}.json`);
  if (!existsSync(file)) throw new Error('Run the reports evaluation first: this one edits those reports.');
  const texts = JSON.parse(readFileSync(file, 'utf8')) as { title: string; text: string; sources: Source[] }[];
  const app = await openApp(join(DATA, MODEL.replace(/\W+/g, '-')));
  try {
    connect(app);
    const spent = async () => (await backend.usageSummary({})).cost;
    const start = await spent();
    await app.invoke('settings_set', { settings: { textModel: MODEL } });
    const docs = texts.map((t) => ({ projectId: null, typeId: 'comprehensive-report', title: t.title, topic: t.title, content: t.text, sources: t.sources }) as unknown as Content);
    const timed = async (request: Parameters<typeof backend.generate>[0]) => {
      const from = Date.now();
      const r = await backend.generate(request);
      return { after: unfenced(r.text), cost: r.cost ?? 0, seconds: (Date.now() - from) / 1000, cut: r.truncated };
    };
    const edits = await once(`edits ${MODEL}`, () => pool(docs.flatMap((d, doc) => passages(d.content, CHANGES.length).map((lines, i) => ({ d, doc, lines, c: CHANGES[i] }))), 5, async ({ d, doc, lines, c }): Promise<Out> =>
      ({ doc, what: c.label, before: linesOf(d.content, lines), ...await timed(await passageRequest(d, lines, c.change, {})) })));
    const turned = await once(`conversions ${MODEL}`, () => pool(docs.flatMap((d, doc) => FORMATS.map((f) => ({ d, doc, f }))), 5, async ({ d, doc, f }): Promise<Out> =>
      ({ doc, what: f, before: '', ...await timed(convertRequest(d, contentType(f)!, {})) })));

    // Only what is new needs a referee: a citation that was kept was judged with its report.
    const claims = (o: Out) => citedClaims(o.after, docs[o.doc].sources).filter((c) => c.text.length >= 25);
    const fresh = edits.flatMap((o, i) => claims(o).filter((c) => !citedClaims(o.before, docs[o.doc].sources).some((b) => b.videoId === c.videoId && b.seconds === c.seconds && b.text === c.text)).map((c, k) => ({ ...c, id: `e${i}.${k}` })));
    const kept = turned.flatMap((o, i) => some(claims(o), 3).map((c, k) => ({ ...c, id: `t${i}.${k}` })));
    const items = [...some(fresh, 40), ...some(kept, 40)];
    const transcripts = new Map((await pool([...new Set(items.map((c) => c.videoId))], 3, (id) => backend.transcript(id))).map((t) => [t.videoId, t]));
    await app.invoke('settings_set', { settings: { textModel: REFEREE } });
    const rulings = await once('rulings edits', () => rule(items, transcripts));

    const share = (id: string) => { const mine = items.filter((c) => c.id.startsWith(id) && rulings[c.id]); return (['yes', 'partly', 'no'] as const).map((g) => `${g} ${mine.filter((c) => rulings[c.id].grade === g).length}`).join(', ') + ` of ${mine.length}`; };
    const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
    const lines: string[] = [];
    for (const { label } of CHANGES) {
      const mine = edits.filter((o) => o.what === label);
      lines.push(`${label}: length x${mean(mine.map((o) => plain(o.after).length / plain(o.before).length)).toFixed(2)}, same kind of block ${mine.filter((o) => marker(o.before) === marker(o.after)).length}/${mine.length}, unusable citations ${mine.reduce((n, o) => n + stamps(o.after).filter((s) => s.includes('@') && !citedClaims(`words before ${s}`, docs[o.doc].sources).length).length, 0)}`);
    }
    lines.push(`edits: ${share('e')}; $${mean(edits.map((o) => o.cost)).toFixed(5)} and ${mean(edits.map((o) => o.seconds)).toFixed(1)}s each, cut off ${edits.filter((o) => o.cut).length}`);
    for (const f of FORMATS) {
      const mine = turned.filter((o) => o.what === f);
      lines.push(`${f}: ${mine.map((o) => plain(o.after).length).join('/')} characters, ${mine.map((o) => stamps(o.after).length).join('/')} citations, ${mine.reduce((n, o) => n + stamps(o.after).filter((s) => !docs[o.doc].content.includes(s)).length, 0)} not in the report`);
    }
    lines.push(`conversions: ${share('t')}; $${mean(turned.map((o) => o.cost)).toFixed(5)} and ${mean(turned.map((o) => o.seconds)).toFixed(1)}s each, cut off ${turned.filter((o) => o.cut).length}`);
    lines.push(`this run spent $${((await spent()) - start).toFixed(3)}`);
    console.log(lines.join('\n'));
    writeFileSync(join(DATA, 'report-edits.txt'), lines.join('\n'));
    writeFileSync(join(DATA, 'items-edits.json'), JSON.stringify(items.map((c) => ({ ...c, ruling: rulings[c.id] })), null, 1));
  } finally {
    await app.close();
  }
});
