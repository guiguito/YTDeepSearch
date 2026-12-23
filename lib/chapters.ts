import type { Chapter, Segment } from '@/types';

/** Which chapters open at which line of the transcript. A chapter may begin in the middle of a line. */
export function chapterLines(chapters: Chapter[], segments: Segment[]): Map<number, Chapter[]> {
  const out = new Map<number, Chapter[]>();
  for (const c of chapters) {
    const i = segments.findIndex((s) => s.start + s.duration / 2 >= c.start);
    if (i >= 0) out.set(i, [...(out.get(i) ?? []), c]);
  }
  return out;
}

/** The second people go back to most. Not the opening, which everyone plays, nor a curve that only falls. */
export function mostReplayed(replayed: number[], length: number): number | null {
  let best = -1;
  for (let i = Math.max(1, Math.ceil(replayed.length * 0.03)); i < replayed.length; i++) {
    const peak = replayed[i] > replayed[i - 1] && replayed[i] >= (replayed[i + 1] ?? 0);
    if (peak && (best < 0 || replayed[i] > replayed[best])) best = i;
  }
  return best < 0 ? null : (best / replayed.length) * length;
}
