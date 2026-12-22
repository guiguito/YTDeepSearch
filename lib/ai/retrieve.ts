import type { Hit, Settings, Video } from '@/types';
import { backend, type TextRequest } from '../backend';
import { CITATION_RULES, passageBlock, plain } from './sources';
import { isText, list, type Generate } from './tasks';
import { about, UNTRUSTED } from './write';

/** Other words the speakers may have used. Without them, only exact words are found. */
async function searchTerms(question: string, titles: string[], opts: { projectId?: string | null; signal?: AbortSignal; generate?: Generate }): Promise<string[]> {
  const prompt = `Someone asks a question about video transcripts. Write search phrases that would find the passages answering it, by keyword.

Question: "${question}"
Some of the videos: ${titles.slice(0, 12).map((t) => `"${t}"`).join(', ') || 'unknown'}

Rules:
- 3 to 6 phrases of 1-4 words. Use words a speaker would say: synonyms, related terms, names, the opposite view.
- If the videos seem to be in another language than the question, include phrases in that language.

Output JSON only: [ { "query": string } ]`;
  return (await list<{ query: string }>('search terms', prompt, (x) => isText(x.query), { maxTokens: 1500, ...opts })).map((x) => x.query).slice(0, 6);
}

/** Merges ranked lists: a passage found by several searches beats one found by a single search. */
export function fuse(lists: Hit[][], maxChars: number, perVideo: number): Hit[] {
  const found = new Map<string, { hit: Hit; score: number }>();
  for (const hits of lists) {
    hits.forEach((hit, rank) => {
      const key = `${hit.videoId}:${hit.start}`;
      const f = found.get(key) ?? { hit, score: 0 };
      f.score += 1 / (20 + rank);
      found.set(key, f);
    });
  }
  const counts = new Map<string, number>();
  const out: Hit[] = [];
  let used = 0;
  for (const { hit } of [...found.values()].sort((a, b) => b.score - a.score)) {
    const n = counts.get(hit.videoId) ?? 0;
    if (n >= perVideo || used + hit.text.length > maxChars) continue;
    counts.set(hit.videoId, n + 1);
    used += hit.text.length;
    out.push({ ...hit, text: plain(hit.text) });
  }
  return out;
}

/** The passages most likely to answer a question, from the whole library or only `videos`. */
export async function findPassages(question: string, opts: { videos?: Video[]; titles?: string[]; maxChars: number; projectId?: string | null; signal?: AbortSignal; generate?: Generate }): Promise<Hit[]> {
  const ids = opts.videos?.map((v) => v.id);
  // Without extra phrases the search is narrower, not useless.
  const terms = await searchTerms(question, opts.titles ?? opts.videos?.map((v) => v.title) ?? [], opts).catch(() => []);
  if (opts.signal?.aborted) return [];
  const lists = await Promise.all([question, ...terms].map((q) => backend.searchLibrary(q, { any: true, videos: ids, limit: 80 })));
  return fuse(lists, opts.maxChars, ids ? Math.max(12, Math.ceil(120 / ids.length)) : 10);
}

/** The videos passages come from, best first. Their order is their citation number. */
export const videosOf = (hits: Hit[]): Video[] => [...new Map(hits.map((h) => [h.videoId, h.video])).values()];

export function libraryRequest(question: string, videos: Video[], hits: Hit[], settings: Settings): TextRequest {
  const system = `You answer questions from someone's personal library of YouTube transcripts. Below are the passages, from ${videos.length} videos, that best match the question.

Rules:
- Answer only from these passages. If they do not answer the question, say so plainly in one or two sentences and name what the library does cover nearby. Do not fill gaps from general knowledge.
${CITATION_RULES}
- Name the speaker or channel when it matters who said something, above all where they disagree.
- Transcripts are auto-generated: fix obvious mis-transcriptions silently.
- Reply in the language of the question. Lead with the answer. Match the length to the question. No heading for a short answer, no preamble.
- ${UNTRUSTED}
${about(settings)}
Passages:
${passageBlock(videos, hits)}`;
  return { feature: 'library question', temperature: 0.4, maxTokens: 10000, reasoningEffort: 'low', messages: [{ role: 'system', content: system }, { role: 'user', content: question }] };
}
