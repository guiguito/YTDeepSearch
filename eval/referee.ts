// What the measurements share: paid work is kept, and a stronger model is the referee.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Transcript } from '@/types';
import { list } from '@/lib/ai/tasks';
import type { Claim } from '@/lib/citations';
import { clock } from '@/lib/format';
import { pool } from './app';

export const REFEREE = process.env.EVAL_REFEREE ?? 'anthropic/claude-sonnet-5.6';

export const DATA = join(import.meta.dirname, '.data');
mkdirSync(DATA, { recursive: true });
/** Paid work is kept, so a run that stops half-way goes on from there. Delete eval/.data to start over. */
export async function once<T>(name: string, work: () => Promise<T>): Promise<T> {
  const file = join(DATA, `${name.replace(/[^\w.-]+/g, '-')}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as T;
  const out = await work();
  writeFileSync(file, JSON.stringify(out, null, 1));
  return out;
}

export type Grade = 'yes' | 'partly' | 'no';
export interface Ruling { grade: Grade; reason: string }

/** Evenly spread, so long answers do not outweigh short ones. */
export const some = <T>(all: T[], n: number) => (all.length <= n ? all : Array.from({ length: n }, (_, i) => all[Math.floor((i * all.length) / n)]));

export const heard = (t: Transcript, seconds: number, before = 30, after = 90) =>
  t.segments.filter((s) => s.start + s.duration > seconds - before && s.start < seconds + after).map((s) => s.text).join(' ');

export async function rule(items: (Claim & { id: string })[], transcripts: Map<string, Transcript>): Promise<Record<string, Ruling>> {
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
