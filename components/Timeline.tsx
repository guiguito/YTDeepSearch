import type { KeyMoment } from '@/lib/ai/moments';
import type { Highlight } from '@/types';
import { clock } from '@/lib/format';

const percent = (at: number, length: number) => `${Math.min(100, (at / length) * 100)}%`;

/** The whole video as a line: key passages, highlights, and where it is now. */
export function Timeline({ length, moments, highlights, now, onSeek }: { length: number; moments: KeyMoment[]; highlights: Highlight[]; now?: number; onSeek: (at: number) => void }) {
  return (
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
  );
}
