'use client';

import { useMemo } from 'react';
import type { Source } from '@/types';
import { changes, type Part } from '@/lib/changes';
import { count } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Cited } from './Cited';
import type { Moment } from './VideoDialog';
import { Button } from './ui/button';

/** Words as they read. Markdown signs would look like part of the change. */
const bare = (s: string) => s.replace(/\*\*|__|`/g, '').replace(/^\s*(#{1,6}|>)\s+/, '');
const Said = ({ kind, text }: Part) =>
  kind === 'added' ? <ins className="rounded-sm bg-good/15 decoration-good decoration-1 underline-offset-4">{bare(text)}</ins>
    : kind === 'removed' ? <del className="rounded-sm bg-destructive/10 text-muted-foreground decoration-destructive">{bare(text)}</del> : bare(text);

/** Two versions as one text: what went is struck through, what came is underlined. */
export function Changes({ before, after, version, sources, busy, onOpen, onUndo, onClose }: { before: string; after: string; version: number; sources: Source[]; busy: boolean; onOpen: (m: Moment) => void; onUndo: () => void; onClose: () => void }) {
  const all = useMemo(() => changes(before, after), [before, after]);
  const n = all.filter((c) => c.kind !== 'same').length;
  return (
    <section aria-label="What changed" className="max-w-[72ch]">
      <div className="no-print sticky top-16 z-10 mb-6 flex flex-wrap items-center gap-2 rounded-md bg-muted px-4 py-2.5">
        <p role="status" className="mr-auto">{n ? `${count(n, 'passage')} changed since version ${version}` : `Same words as version ${version}`}</p>
        <Button size="sm" variant="outline" disabled={busy} onClick={onUndo}>Undo this change</Button>
        <Button size="sm" onClick={onClose}>Done</Button>
      </div>
      {all.map((c, i) => c.kind === 'edited' ? (
        <div key={i} className="doc"><p className={cn('border-l-2 border-primary pl-4 whitespace-pre-wrap', /^\s*#/.test(c.parts[0]?.text ?? '') && 'font-semibold')}>{c.parts.map((p, k) => <Said key={k} {...p} />)}</p></div>
      ) : (
        <div key={i} className={cn(c.kind === 'added' && 'mb-4 border-l-2 border-good bg-good/10 pl-4', c.kind === 'removed' && 'mb-4 border-l-2 border-destructive pl-4 line-through opacity-60')}>
          {c.kind !== 'same' && <span className="sr-only">{c.kind === 'added' ? 'Added: ' : 'Removed: '}</span>}
          <Cited markdown={c.text} sources={sources} onOpen={onOpen} />
        </div>
      ))}
    </section>
  );
}
