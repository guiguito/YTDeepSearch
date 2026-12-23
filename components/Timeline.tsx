import type { KeyMoment } from '@/lib/ai/moments';
import type { Chapter, Highlight } from '@/types';
import { clock } from '@/lib/format';

const percent = (at: number, length: number) => `${Math.min(100, (at / length) * 100)}%`;

interface Props {
  length: number;
  moments: KeyMoment[];
  highlights: Highlight[];
  chapters: Chapter[];
  /** How often each part is replayed, drawn as hills above the line. */
  replayed: number[];
  now?: number;
  onSeek: (at: number) => void;
}

/** The whole video as a line: chapters, key passages, highlights, what people replay, and where it is now. */
export function Timeline({ length, moments, highlights, chapters, replayed, now, onSeek }: Props) {
  return (
    <>
    {replayed.length > 1 && (
      <svg aria-hidden viewBox={`0 0 ${replayed.length - 1} 1`} preserveAspectRatio="none" className="-mb-1.5 block h-7 w-full text-moment-dot">
        <path d={`M0 1 ${replayed.map((v, i) => `L${i} ${(1 - v).toFixed(2)}`).join(' ')} L${replayed.length - 1} 1Z`} fill="currentColor" opacity="0.3" />
      </svg>
    )}
    <div className="relative h-5" role="group" aria-label="Passages on the timeline">
      <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-border" />
      {moments.map((m) => (
        <button
          key={m.start}
          type="button"
          title={`${m.title}, ${clock(m.start)}`}
          aria-label={`Play ${m.title}, at ${clock(m.start)}`}
          onClick={() => onSeek(m.start)}
          style={{ left: percent(m.start, length), width: percent(m.end - m.start, length) }}
          className="group absolute inset-y-0 min-w-1.5"
        >
          <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-moment-dot transition-[height] group-hover:h-3" />
        </button>
      ))}
      {/* Gaps in the line, over the passages. The chapters themselves are listed beside the video. */}
      {chapters.map((c) => c.start > 0 && <span key={c.start} aria-hidden style={{ left: percent(c.start, length) }} className="pointer-events-none absolute top-1/2 h-1.5 w-0.5 -translate-1/2 bg-background" />)}
      {highlights.map((h) => (
        <button
          key={h.id}
          type="button"
          title={h.note || h.text}
          aria-label={`Play your highlight at ${clock(h.start)}`}
          onClick={() => onSeek(h.start)}
          style={{ left: percent(h.start, length) }}
          className="absolute inset-y-0 z-10 grid w-3 -translate-x-1/2 place-items-center"
        >
          <span className="h-4 w-1 rounded-full bg-primary ring-2 ring-background" />
        </button>
      ))}
      {now !== undefined && <span aria-hidden style={{ left: percent(now, length) }} className="pointer-events-none absolute top-1/2 z-20 size-2.5 -translate-1/2 rounded-full bg-foreground ring-2 ring-background" />}
    </div>
    </>
  );
}
