'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, CircleCheck, Info } from 'lucide-react';
import type { Content } from '@/types';
import { compact, count, day, hoursMinutes } from '@/lib/format';
import { channels, lanes, remarks, rowsOf, type Row } from '@/lib/overview';
import { cn } from '@/lib/utils';
import { useWorkspace } from '@/lib/workspace';
import { VideoDialog, type Moment } from '../VideoDialog';
import { Thumb } from '../VideoRow';

type Key = 'seconds' | 'views' | 'published' | 'words' | 'cited';
const COLUMNS: [Key, string][] = [['seconds', 'Length'], ['views', 'Views'], ['published', 'Published'], ['words', 'Words said'], ['cited', 'Cited']];

/** Whether the videos of a project can be relied on: who made them, when, what they say and what was used. */
export function Overview({ documents }: { documents: Content[] }) {
  const ws = useWorkspace();
  const [moment, setMoment] = useState<Moment | null>(null);
  const [sort, setSort] = useState<{ key: Key; down: boolean } | null>(null);
  const rows = rowsOf(ws.selected, ws.transcripts, documents, ws.messages);
  const reading = rows.some((r) => r.words === null);
  const written = documents.length + ws.messages.filter((m) => m.role === 'assistant').length;
  const notes = remarks(rows, written);
  const makers = channels(rows);
  const sum = (key: 'seconds' | 'views' | 'words') => rows.reduce((n, r) => n + (r[key] ?? 0), 0);
  const languages = [...new Set(rows.map((r) => r.language).filter(Boolean))];
  const play = (r: Row) => setMoment({ videoId: r.video.id, title: r.video.title });
  const sorted = sort ? [...rows].sort((a, b) => ((a[sort.key] ?? -1) - (b[sort.key] ?? -1)) * (sort.down ? -1 : 1)) : rows;
  const most = Math.max(...rows.map((r) => r.cited), 1);

  return (
    <div className="space-y-10">
      <section aria-label="Worth knowing">
        <ul className="space-y-2">
          {notes.map((n) => <li key={n} className="flex items-start gap-2.5"><Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{n}</li>)}
          {!notes.length && !reading && <li className="flex items-start gap-2.5"><CircleCheck className="mt-0.5 size-4 shrink-0 text-good" aria-hidden />Nothing stands out against this selection.</li>}
        </ul>
        <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-5 border-y py-5 sm:grid-cols-4">
          <Figure label="To watch" value={hoursMinutes(sum('seconds'))} more={`${hoursMinutes(sum('seconds') / rows.length)} on average`} />
          <Figure label="Channels" value={String(makers.length)} more={makers[0].videos > 1 ? `${makers[0].videos} videos by ${makers[0].name}` : 'One video each'} />
          <Figure label="Words said" value={compact(sum('words'))} more={reading ? 'Still reading captions' : languages.join(', ') || 'No captions'} />
          <Figure label="Views" value={compact(sum('views'))} more={`${compact(Math.round(sum('views') / rows.length))} on average`} />
        </dl>
      </section>

      <Timeline rows={rows} onPlay={play} />

      <section>
        <h2 className="mb-3 text-lg">Every video</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b text-left text-xs">
                <th scope="col" className="py-2 font-medium text-muted-foreground">Video</th>
                {COLUMNS.map(([key, label]) => {
                  const on = sort?.key === key;
                  const Arrow = on && !sort.down ? ArrowUp : ArrowDown;
                  return (
                    <th key={key} scope="col" aria-sort={on ? (sort.down ? 'descending' : 'ascending') : 'none'} className="py-1 pl-4 text-right font-medium whitespace-nowrap">
                      <button type="button" className={cn('inline-flex items-center gap-1 rounded py-1 text-muted-foreground hover:text-foreground', on && 'text-foreground')} onClick={() => setSort({ key, down: on ? !sort.down : true })}>
                        <Arrow className={cn('size-3', !on && 'opacity-0')} aria-hidden />{label}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.video.id} className="border-b align-middle">
                  <th scope="row" className="w-full min-w-72 py-2.5 text-left font-normal">
                    <div className="flex items-center gap-3">
                      <Thumb video={r.video} onPlay={() => play(r)} className="w-20" />
                      <div className="min-w-0"><p className="line-clamp-2 font-medium">{r.video.title}</p><p className="text-xs text-muted-foreground">{r.video.channelName}</p></div>
                    </div>
                  </th>
                  <td className="pl-4 text-right whitespace-nowrap">{r.video.duration}</td>
                  <td className="pl-4 text-right whitespace-nowrap" title={r.views.toLocaleString('en')}>{compact(r.views)}</td>
                  <td className="pl-4 text-right whitespace-nowrap">{r.published ? day(r.published) : 'Unknown'}</td>
                  <td className="pl-4 text-right whitespace-nowrap">{r.words === null ? 'Reading' : r.words ? r.words.toLocaleString('en') : 'None'}{r.language && languages.length > 1 && <span className="block text-xs text-muted-foreground">{r.language}</span>}</td>
                  <td className="pl-4 text-right whitespace-nowrap">
                    {written ? r.cited || 'Never' : 'Nothing written'}
                    {r.cited > 0 && <span aria-hidden className="mt-1 ml-auto block h-1 rounded-l bg-primary" style={{ width: `max(3px, ${(r.cited / most) * 100}%)` }} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
    </div>
  );
}

const Figure = ({ label, value, more }: { label: string; value: string; more: string }) => (
  <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd><span className="block text-xl font-semibold">{value}</span><span className="block truncate text-xs text-muted-foreground" title={more}>{more}</span></dd></div>
);

/** One dot per video, from the oldest to today. */
function Timeline({ rows, onPlay }: { rows: Row[]; onPlay: (r: Row) => void }) {
  const [now] = useState(() => Date.now());
  const dated = rows.filter((r) => r.published).sort((a, b) => a.published! - b.published!);
  if (dated.length < 2) return null;
  const from = Math.min(dated[0].published!, now - 7 * 86_400_000);
  const at = dated.map((r) => (r.published! - from) / (now - from));
  const lane = lanes(at, 0.025);
  const height = (Math.max(...lane) + 1) * 22;
  // A mark at each new year, as many as fit.
  const first = new Date(from).getFullYear() + 1;
  const years = Array.from({ length: Math.max(0, new Date(now).getFullYear() - first + 1) }, (_, i) => first + i);
  const every = Math.ceil(years.length / 8);
  const marks = years.filter((_, i) => i % every === 0).map((y) => ({ y, x: (new Date(y, 0, 1).getTime() - from) / (now - from) })).filter(({ x }) => x > 0.12 && x < 0.92);
  return (
    <section>
      <h2 className="text-lg">When they were published</h2>
      <p className="text-muted-foreground">{count(dated.length, 'video')}, from {day(dated[0].published!)} to {day(dated.at(-1)!.published!)}</p>
      <div className="mt-4 px-3">
        <div className="relative border-b border-input" style={{ height: height + 6 }}>
          {marks.map(({ y, x }) => <span key={y} aria-hidden className="absolute inset-y-0 border-l border-dashed" style={{ left: `${x * 100}%` }} />)}
          {dated.map((r, i) => (
            <button
              key={r.video.id} type="button" onClick={() => onPlay(r)}
              aria-label={`${r.video.title}, ${day(r.published!)}`} title={`${r.video.title}\n${r.video.channelName}, ${day(r.published!)}`}
              className="group absolute grid size-6 -translate-x-1/2 place-items-center rounded-full" style={{ left: `${at[i] * 100}%`, bottom: lane[i] * 22 }}
            ><span className="size-3 rounded-full bg-primary ring-2 ring-background transition-transform group-hover:scale-125" /></button>
          ))}
        </div>
        <div aria-hidden className="relative mt-1 h-5 text-xs text-muted-foreground">
          <span className="absolute left-0 -translate-x-3">{new Date(from).getFullYear()}</span>
          {marks.map(({ y, x }) => <span key={y} className="absolute -translate-x-1/2" style={{ left: `${x * 100}%` }}>{y}</span>)}
          <span className="absolute right-0 translate-x-3">Today</span>
        </div>
      </div>
    </section>
  );
}
