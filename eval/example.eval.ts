// Makes src-tauri/src/example.json, the project the app shows to someone without a key.
//   npm run app:debug && EXAMPLE=1 npm run eval -- example
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { Transcript } from '@/types';
import { checkCitations } from '@/lib/ai/check';
import { contentType } from '@/lib/ai/contentTypes';
import { findMoments } from '@/lib/ai/moments';
import { chatRequest, draftRequest, type Context } from '@/lib/ai/write';
import { backend } from '@/lib/backend';
import { citedClaims, toSources } from '@/lib/citations';
import { firstHeading } from '@/lib/export';
import { DEFAULT_TEXT_MODEL } from '@/lib/models';
import { openApp, pool, connect } from './app';

const TOPIC = 'Parker Solar Probe';
/** All by NASA, whose videos are free to use, and all with captions NASA wrote. */
const VIDEOS = ['i_z19KPvV1w', 'LkaLfbuB_6E', 'k1dTwEyuD44'];
const QUESTIONS = ['How does the spacecraft survive the heat?', 'What did it find out about the solar wind?'];
const REASONS = ['The plan: why the Sun, how to get there, and how to keep cool.', 'The first time a spacecraft entered the corona, and what it found.', 'The record approach of December 2024, with images from inside the corona.'];

it.runIf(process.env.EXAMPLE)('makes the example project', async () => {
  const app = await openApp(join(import.meta.dirname, '.data/example'));
  try {
    connect(app);
    const read = await pool(VIDEOS, 3, (id) => backend.transcript(id));
    for (const t of read) expect(t.auto, `${t.video?.title} needs captions by its maker`).toBe(false);
    const videos = read.map((t, i) => ({ ...t.video!, description: t.video!.description.slice(0, 600), pickedByAi: true, reason: REASONS[i] }));
    const transcripts: Record<string, Transcript> = Object.fromEntries(read.map((t) => [t.videoId, t]));
    const context: Context = { topic: TOPIC, videos, transcripts, settings: {}, modelContext: 1_000_000, projectId: null };
    const sources = toSources(videos);

    const answers = await pool(QUESTIONS, 2, (q) => backend.generate(chatRequest(context, [], q)));
    const report = await backend.generate(draftRequest(context, contentType('comprehensive-report')!, 'At most 500 words. Title it with what was learned, not with the name of the probe.'));
    const texts = [...answers.map((a) => a.text), report.text];
    const kept: Record<string, unknown> = {};
    for (const text of texts) {
      const { verdicts } = await checkCitations(text, sources);
      citedClaims(text, sources).forEach((c, i) => {
        kept[`check:${c.videoId}:${c.seconds}:${c.text}`] = verdicts[i];
        if (verdicts[i]?.verdict !== 'yes') console.log(verdicts[i], c);
      });
    }
    for (const t of read) kept[`moments:${t.videoId}`] = await findMoments(t, t.video!.title);
    const line = transcripts.LkaLfbuB_6E.segments.find((s) => /dream come true/i.test(s.text))!;
    writeFileSync(join(import.meta.dirname, '../src-tauri/src/example.json'), `${JSON.stringify({
      name: 'Example: a spacecraft inside the Sun’s atmosphere',
      topic: TOPIC,
      videos,
      icebreakers: [],
      transcripts: read.map((t) => ({ ...t, video: { ...t.video, description: t.video!.description.slice(0, 600) } })),
      messages: QUESTIONS.flatMap((q, i) => [{ role: 'user', content: q, sources: [], model: null }, { role: 'assistant', content: answers[i].text, sources, model: DEFAULT_TEXT_MODEL }]),
      report: { typeId: 'comprehensive-report', title: firstHeading(report.text), content: report.text, sources },
      highlight: { videoId: 'LkaLfbuB_6E', start: line.start, text: line.text, note: 'The project scientist, on the day it happened' },
      kept,
    }, null, 1)}\n`);
    console.log(texts.join('\n\n=====\n\n'), '\n', JSON.stringify(Object.entries(kept).filter(([k]) => k.startsWith('moments')), null, 1), (await backend.usageSummary({})).cost);
  } finally {
    await app.close();
  }
});
