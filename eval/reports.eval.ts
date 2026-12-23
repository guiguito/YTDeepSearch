// The same question as quality.eval.ts, for long texts: do the citations in reports and deep research hold up?
//   npm run app:debug && npm run eval -- reports
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';
import type { Source } from '@/types';
import { savedChecks, checkCitations } from '@/lib/ai/check';
import { contentType } from '@/lib/ai/contentTypes';
import { runResearch } from '@/lib/ai/research';
import { draftRequest } from '@/lib/ai/write';
import { backend } from '@/lib/backend';
import { citedClaims, onlyCited, toSources, type Claim } from '@/lib/citations';
import { DEFAULT_TEXT_MODEL } from '@/lib/models';
import { connect, openApp, pool } from './app';
import { DATA, heard, once, REFEREE, rule, some, type Grade } from './referee';
import questions from './questions.json';

const MODEL = process.env.EVAL_MODELS?.split(',')[0] ?? DEFAULT_TEXT_MODEL;
const RESEARCH = ['Is a heat pump worth it in an old house?', 'Does taking cold showers actually improve your health?'];

interface Text { kind: 'report' | 'research'; title: string; text: string; sources: Source[]; cost: number; seconds: number }

it('measures citations in reports and research', async () => {
  const app = await openApp(join(DATA, MODEL.replace(/\W+/g, '-')));
  try {
    connect(app);
    const choose = (textModel: string) => app.invoke('settings_set', { settings: { textModel } });
    await choose(MODEL);
    const model = (await backend.models()).find((m) => m.id === MODEL)!;
    const reports = await once(`reports ${MODEL}`, () => pool(questions.topics, 5, async (t): Promise<Text> => {
      const read = await Promise.all(t.videos.map((id) => backend.transcript(id)));
      const videos = read.map((r) => r.video!);
      const from = Date.now();
      const r = await backend.generate(draftRequest({ topic: t.topic, videos, transcripts: Object.fromEntries(read.map((x) => [x.videoId, x])), settings: {}, modelContext: model.context, projectId: null }, contentType('comprehensive-report')!));
      return { kind: 'report', title: t.topic, text: r.text, sources: toSources(videos), cost: r.cost ?? 0, seconds: (Date.now() - from) / 1000 };
    }));
    const research = await pool(RESEARCH, 2, (question, n) => once(`research ${n} ${MODEL}`, async (): Promise<Text> => {
      const p = await backend.createProject(question, question, []);
      const never = new AbortController().signal;
      const from = Date.now();
      // Checked afterwards, like the reports.
      const r = (await runResearch({ question, limit: 0.15, price: model, modelContext: model.context, settings: { checkCitations: false }, projectId: p.id, onProgress: () => {}, signal: never, enough: never }))!;
      const cited = onlyCited(r.text, r.sources);
      return { kind: 'research', title: question, text: cited.text, sources: cited.sources, cost: r.spent, seconds: (Date.now() - from) / 1000 };
    }));

    const texts = [...reports, ...research];
    const items = texts.flatMap((t, n) =>
      some(citedClaims(t.text, t.sources).filter((c) => c.text.length >= 25), t.kind === 'report' ? 12 : 20).map((c: Claim, i) => ({ ...c, id: `${n}.${i}`, kind: t.kind })));
    const transcripts = new Map((await pool([...new Set(items.map((c) => c.videoId))], 3, (id) => backend.transcript(id))).map((t) => [t.videoId, t]));
    const checks: Record<string, Grade | undefined> = {};
    for (const [n, t] of texts.entries()) {
      await checkCitations(t.text, t.sources);
      const { verdicts } = await savedChecks(t.text, t.sources);
      citedClaims(t.text, t.sources).forEach((c, i) => {
        for (const x of items) if (x.id.startsWith(`${n}.`) && x.videoId === c.videoId && x.seconds === c.seconds && x.text === c.text) checks[x.id] = verdicts[i]?.verdict;
      });
    }
    await choose(REFEREE);
    const rulings = await once('rulings reports', () => rule(items, transcripts));

    const lines: string[] = [];
    for (const kind of ['report', 'research'] as const) {
      const mine = items.filter((c) => c.kind === kind && rulings[c.id]);
      const share = (g: Grade) => { const n = mine.filter((c) => rulings[c.id].grade === g).length; return `${g} ${Math.round((n / mine.length) * 100)}% (${n}/${mine.length})`; };
      const weak = mine.filter((c) => rulings[c.id].grade !== 'yes');
      const flagged = (all: typeof mine) => `${all.filter((c) => checks[c.id] && checks[c.id] !== 'yes').length}/${all.length}`;
      const of = texts.filter((t) => t.kind === kind);
      lines.push(`${kind}: ${share('yes')}, ${share('partly')}, ${share('no')}; the check flags ${flagged(weak)} weak, ${flagged(mine.filter((c) => rulings[c.id].grade === 'yes'))} good; ${of.map((t) => `${t.sources.length} videos ${citedClaims(t.text, t.sources).length} citations $${t.cost.toFixed(4)} ${Math.round(t.seconds)}s`).join(' | ')}`);
    }
    lines.push(`this app has spent $${(await backend.usageSummary({})).cost.toFixed(3)} in all`);
    console.log(lines.join('\n'));
    writeFileSync(join(DATA, 'report-reports.txt'), lines.join('\n'));
    writeFileSync(join(DATA, 'items-reports.json'), JSON.stringify(items.map((c) => ({ ...c, ruling: rulings[c.id], check: checks[c.id], heard: heard(transcripts.get(c.videoId)!, c.seconds) })), null, 1));
  } finally {
    await app.close();
  }
});
