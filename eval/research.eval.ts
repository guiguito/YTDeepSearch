// One deep research run, measured: `EVAL_PROVIDER=claude npm run eval -- research`. Compare providers by running it once for each.
// `EVAL_DEEPER=1` also takes that report further, and counts how much of it was left alone. `EVAL_FROM=<its .json>` starts from an earlier one.
// With a command-line tool it counts in the plan of whoever runs it. The citations are always checked by the same OpenRouter model.
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { checkCitations } from '@/lib/ai/check';
import { runResearch, type Previous, type Progress } from '@/lib/ai/research';
import { backend } from '@/lib/backend';
import { onlyCited } from '@/lib/citations';
import type { CliTool } from '@/types';
import { connect, openApp } from './app';

const PROVIDER = process.env.EVAL_PROVIDER as CliTool | undefined;
const VIDEOS = Number(process.env.EVAL_VIDEOS ?? 10);
const QUESTION = process.env.EVAL_QUESTION ?? 'Is a heat pump worth it in an old stone house with radiators?';
const PROGRAM = { claude: 'claude', codex: 'codex', vibe: 'vibe', antigravity: 'agy' };

const sentences = (text: string) => text.split(/\n+|(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length > 20);

it('measures one research run', async () => {
  const data = mkdtempSync(join(tmpdir(), 'yds-research-'));
  if (PROVIDER) {
    // The app looks for tools in a home folder of its own here, so this one leads to the real one.
    const real = execFileSync('/bin/sh', ['-c', `command -v ${PROGRAM[PROVIDER]} || ls ${homedir()}/.gemini/bin/agy`]).toString().trim();
    const bin = join(data, 'home/.local/bin');
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, PROGRAM[PROVIDER]), `#!/bin/sh\nHOME="${homedir()}" exec "${real}" "$@"\n`);
    chmodSync(join(bin, PROGRAM[PROVIDER]), 0o755);
  }
  const app = await openApp(data);
  try {
    connect(app);
    const settings = { setupDone: true, checkCitations: false, provider: PROVIDER };
    await backend.saveSettings(settings);
    const model = (await backend.models()).find((m) => m.id === 'mistralai/mistral-5-flash')!;
    const project = await backend.createProject(QUESTION, QUESTION, []);
    const measure = async (name: string, previous?: Previous) => {
      const from = Date.now();
      let last: Progress | undefined;
      const r = (await runResearch({
        question: QUESTION, limit: 0.25, atMost: VIDEOS, price: PROVIDER ? { promptPrice: 0, completionPrice: 0 } : model, modelContext: PROVIDER ? 200_000 : model.context, previous,
        settings, projectId: project.id, signal: new AbortController().signal, enough: new AbortController().signal, onProgress: (p) => { last = p; },
      }))!;
      const seconds = Math.round((Date.now() - from) / 1000);
      const old = previous?.sources.length ?? 0;
      const cited = onlyCited(r.text, r.sources, old);
      const { rows } = await backend.usageLog({ limit: 200 });
      // The checks come after, so that they are not counted, and always from the same model.
      await backend.saveSettings({ ...settings, provider: undefined });
      const { verdicts } = await checkCitations(cited.text, cited.sources, { projectId: project.id });
      await backend.saveSettings(settings);
      const say = (v: string) => verdicts.filter((x) => x?.verdict === v).length;
      const out = join(process.env.EVAL_OUT ?? tmpdir(), `${name}-${PROVIDER ?? 'openrouter'}.md`);
      writeFileSync(out, `${cited.text}\n\n${cited.sources.map((s, i) => `[${i + 1}] ${s.title}, ${s.channelName}, ${s.duration}`).join('\n')}\n\n${verdicts.flatMap((v, i) => (v && v.verdict !== 'yes' ? [`${i + 1}: ${v.verdict} ${v.reason}`] : [])).join('\n')}\n`);
      writeFileSync(out.replace(/md$/, 'json'), JSON.stringify(cited));
      const mine = rows.filter((u) => u.feature.startsWith('research') && u.createdAt >= from);
      console.log([
        `${name}, ${PROVIDER ?? 'openrouter'}: ${seconds} s, ${r.videos.length} useful videos of at most ${VIDEOS}, ${cited.text.split(/\s+/).length} words, cut off: ${r.truncated}`,
        `citations: ${verdicts.length} from ${cited.sources.length} videos; hold up ${say('yes')}, partly ${say('partly')}, no ${say('no')}, unchecked ${verdicts.filter((v) => !v).length}`,
        `${mine.length} calls, ${mine.filter((u) => u.status === 'error').length} failed, tokens ${mine.reduce((n, u) => n + u.promptTokens, 0)} read and ${mine.reduce((n, u) => n + u.completionTokens, 0)} written, $${mine.reduce((n, u) => n + u.cost, 0).toFixed(4)}`,
        `videos picked: ${['read', 'nothing', 'failed'].map((x) => `${last!.videos.filter((v) => v.state === x).length} ${x}`).join(', ')}`,
        ...last!.steps,
        ...mine.filter((u) => u.error).map((u) => `error in ${u.feature}: ${u.error}`),
        ...(previous ? [`${sentences(previous.text).filter((x) => cited.text.includes(x)).length} of ${sentences(previous.text).length} sentences left word for word, ${cited.sources.length - old} new sources`] : []),
        out,
      ].join('\n'));
      return cited;
    };
    const first: Awaited<ReturnType<typeof measure>> = process.env.EVAL_FROM ? JSON.parse(readFileSync(process.env.EVAL_FROM, 'utf8')) : await measure('research');
    expect(first.sources.length).toBeGreaterThan(0);
    if (!process.env.EVAL_DEEPER && !process.env.EVAL_FROM) return;
    const deeper = await measure('deeper', { ...first, known: first.sources.map((s) => s.videoId), wish: process.env.EVAL_WISH ?? '' });
    expect(deeper.sources.slice(0, first.sources.length)).toEqual(first.sources);
    expect(deeper.sources.length).toBeGreaterThan(first.sources.length);
  } finally {
    await app.close();
    rmSync(data, { recursive: true, force: true });
  }
}, 600_000);
