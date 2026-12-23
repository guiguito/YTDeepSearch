'use client';

import type { Content } from '@/types';
import { typeName } from '@/lib/ai/contentTypes';
import { backend } from '@/lib/backend';
import { opening } from '@/lib/export';
import { ago, count } from '@/lib/format';
import { cn } from '@/lib/utils';

/** A document as the start of its page, readable as it is. `wide`: the one that matters most here. */
export function DocumentCard({ doc, onOpen, wide }: { doc: Content; onOpen: () => void; wide?: boolean }) {
  const cover = doc.images.find((i) => i.id === doc.coverId);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn('group flex w-full overflow-hidden rounded-xl border bg-card text-left transition-colors hover:border-primary', wide ? 'min-h-64' : 'h-72 flex-col')}
    >
      {cover && <img src={backend.imageUrl(cover)} alt="" loading="lazy" className={cn('shrink-0 bg-muted object-cover', wide ? 'order-last w-2/5' : 'h-28 w-full')} />}
      <span className={cn('flex min-h-0 min-w-0 flex-1 flex-col', wide ? 'p-6' : 'p-4')}>
        <span className={cn('shrink-0 font-semibold tracking-tight text-balance group-hover:text-primary', wide ? 'line-clamp-2 text-xl leading-snug' : 'line-clamp-2 text-base leading-snug')}>{doc.title}</span>
        {/* Read out loud, the title and what it is are enough. */}
        <span aria-hidden className={cn('mt-2 min-h-0 flex-1 overflow-hidden whitespace-pre-line text-muted-foreground', wide ? 'max-h-36 columns-[24rem] gap-8 text-[0.95rem] leading-6' : 'mask-b-from-60% text-[0.8rem] leading-5')}>{opening(doc.content)}</span>
        <span className="mt-3 flex shrink-0 items-baseline justify-between gap-3 text-xs text-muted-foreground">
          <span className="min-w-0 truncate"><span className="font-medium text-foreground">{typeName(doc.typeId)}</span>{wide ? doc.sources.length > 0 && ` from ${count(doc.sources.length, 'video')}` : doc.projectName && ` in ${doc.projectName}`}</span>
          <span className="shrink-0">{ago(doc.updatedAt)}</span>
        </span>
      </span>
    </button>
  );
}

export function DocumentCards({ documents, onOpen }: { documents: Content[]; onOpen: (d: Content) => void }) {
  return <ul className="grid grid-cols-2 gap-4 lg:grid-cols-3">{documents.map((d) => <li key={d.id}><DocumentCard doc={d} onOpen={() => onOpen(d)} /></li>)}</ul>;
}
