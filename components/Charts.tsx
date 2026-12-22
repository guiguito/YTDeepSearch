'use client';

import { useState } from 'react';
import type { Bucket } from '@/types';
import { count, usd } from '@/lib/format';
import { niceMax, type Column } from '@/lib/usage';

/** Spend over time. One hue: the only thing encoded is the amount. */
export function SpendColumns({ data }: { data: Column[] }) {
  const [over, setOver] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => d.cost)));
  const every = Math.ceil(data.length / 8);
  const hovered = over === null ? null : data[over];
  return (
    <figure aria-label="Cost over time" className="relative pt-2 pl-16">
      <div className="relative h-44" onMouseLeave={() => setOver(null)}>
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -top-2 right-full mr-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{usd(max * f)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {data.map((d, i) => (
            // The whole column is the target, not only its bar.
            <div key={d.key} className="flex h-full min-w-0 flex-1 items-end justify-center px-px hover:bg-accent/60" onMouseEnter={() => setOver(i)}>
              <div className="w-full max-w-6 rounded-t bg-primary" style={{ height: d.cost ? `max(2px, ${(d.cost / max) * 100}%)` : 0 }} />
            </div>
          ))}
        </div>
        {hovered && (
          <div className="pointer-events-none absolute -top-1 z-10 -translate-x-1/2 rounded-md border bg-popover px-3 py-2 text-xs whitespace-nowrap shadow-md" style={{ left: `clamp(4rem, ${((over! + 0.5) / data.length) * 100}%, calc(100% - 4rem))` }}>
            <span className="block font-semibold tabular-nums">{usd(hovered.cost)}</span>
            <span className="text-muted-foreground">{hovered.label}, {count(hovered.calls, 'call')}</span>
          </div>
        )}
      </div>
      <div className="mt-2 flex text-xs text-muted-foreground" aria-hidden>
        {data.map((d, i) => <span key={d.key} className="min-w-0 flex-1 text-center whitespace-nowrap">{i % every === 0 && <span className="inline-block -translate-x-0">{d.label}</span>}</span>)}
      </div>
      <details className="mt-3 -ml-16 text-xs">
        <summary className="cursor-pointer text-muted-foreground">Show as a table</summary>
        <div className="mt-2 max-h-60 overflow-y-auto">
          <table className="w-full max-w-md tabular-nums">
            <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-medium">When</th><th className="text-right font-medium">Calls</th><th className="text-right font-medium">Cost</th></tr></thead>
            <tbody>{data.filter((d) => d.calls).map((d) => <tr key={d.key} className="border-t"><td className="py-1">{d.label}</td><td className="text-right">{d.calls}</td><td className="text-right">{usd(d.cost)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

const TOP = 6;

/** Ranked amounts. Every value is written out, so no axis is needed. Picking a row filters the page. */
export function Ranked({ title, data, name, onPick }: { title: string; data: Bucket[]; name: (b: Bucket) => string; onPick?: (key: string) => void }) {
  const max = Math.max(...data.map((b) => b.cost), Number.MIN_VALUE);
  const rest = data.slice(TOP);
  return (
    <section>
      <h2 className="mb-3 text-base">{title}</h2>
      <ul className="space-y-1">
        {data.slice(0, TOP).map((b) => {
          const row = (
            <>
              <span className="flex justify-between gap-3">
                <span className="truncate">{name(b)}</span>
                <span className="shrink-0 tabular-nums">{usd(b.cost)}</span>
              </span>
              <span className="mt-1 block h-1.5 rounded-r bg-primary" style={{ width: `max(2px, ${(b.cost / max) * 100}%)` }} />
            </>
          );
          const tip = `${name(b)}: ${count(b.calls, 'call')}, ${count(b.tokens, 'token')}`;
          return (
            <li key={b.key}>
              {onPick && b.key ? <button type="button" title={tip} onClick={() => onPick(b.key)} className="-mx-2 block w-[calc(100%+1rem)] rounded-md px-2 py-1.5 text-left hover:bg-accent">{row}</button> : <div title={tip} className="py-1.5">{row}</div>}
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{rest.length} more, {usd(rest.reduce((n, b) => n + b.cost, 0))}</p>}
    </section>
  );
}
