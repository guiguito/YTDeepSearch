import type { Hit, Settings, Source, Transcript, Video } from '@/types';
import { backend, type TextOptions } from '../backend';
import { toSources } from '../citations';
import { fuse, videosOf } from './retrieve';
import { charCap, CITATION_RULES, passageBlock, sourceBlock } from './sources';
import { about, UNTRUSTED } from './write';

export const BRIEF_VIDEOS = 8;

/** What is new in some fresh videos, held against what the library already says. */
export async function writeBrief(fresh: Video[], o: { settings: Settings; modelContext: number; setSources?: (s: Source[]) => void } & TextOptions) {
  const videos = fresh.slice(0, BRIEF_VIDEOS);
  const read = await Promise.allSettled(videos.map((v) => backend.transcript(v.id)));
  const transcripts: Record<string, Transcript | undefined> = {};
  read.forEach((r) => { if (r.status === 'fulfilled') transcripts[r.value.videoId] = r.value; });
  if (!Object.keys(transcripts).length) throw new Error('None of the new videos has captions that can be read yet. Try again later.');
  if (o.signal?.aborted) return null;

  const isNew = new Set(videos.map((v) => v.id));
  const related = await Promise.all(videos.map((v) => backend.searchLibrary(v.title, { any: true, limit: 40 })));
  const older: Hit[] = fuse(related.map((hits) => hits.filter((h) => !isNew.has(h.videoId))), 12_000, 4);
  const known = videosOf(older).slice(0, 6);

  const sources = toSources([...videos, ...known]);
  o.setSources?.(sources);

  const system = `You brief someone on new YouTube videos from channels and topics they follow, so they can decide what deserves their time.

Write in markdown:
- First line: "# " and a title that names the most interesting news, not "Brief" or a date.
- Two or three sentences: what matters most across all of it.
- "## What's new": the new claims, results and announcements, grouped by subject, not by video. Skip what is merely repeated.
- "## Against what you know": only if the older videos below are really about the same thing. Say where the new videos contradict, update or confirm them. Leave the section out otherwise.
- "## Worth watching": the few passages worth seeing yourself, as a list, each with its citation and why, in one line. Leave out what the text above already covers fully.
Rules:
- Short. A page at most. If a video has nothing new, say so in half a sentence or leave it out.
${CITATION_RULES}
- ${UNTRUSTED}
${about(o.settings)}
New videos, numbered from 1:
${sourceBlock(videos, transcripts, charCap(o.modelContext, videos.length + 2, 60_000))}
${known.length ? `\n=====\nOlder videos they already have, numbered from ${videos.length + 1}. Only matching passages are shown:\n${passageBlock(known, older, videos.length + 1)}` : ''}`;
  const r = await backend.generate(
    { feature: 'brief', temperature: 0.5, maxTokens: 8000, reasoningEffort: 'low', messages: [{ role: 'system', content: system }, { role: 'user', content: 'Write the brief.' }] },
    { onText: o.onText, signal: o.signal },
  );
  return { ...r, sources, covered: videos.map((v) => v.id) };
}
