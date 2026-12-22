'use client';

import { FileText } from 'lucide-react';
import type { Content } from '@/types';
import { typeName } from '@/lib/ai/contentTypes';
import { backend } from '@/lib/backend';
import { ago } from '@/lib/format';

export function DocumentList({ documents, onOpen, compact }: { documents: Content[]; onOpen: (id: string) => void; compact?: boolean }) {
  return (
    <ul className="divide-y border-y">
      {documents.map((d) => {
        const cover = d.images.find((i) => i.id === d.coverId);
        return (
          <li key={d.id}>
            <button type="button" onClick={() => onOpen(d.id)} className="flex w-full items-center gap-4 py-3 pr-2 text-left hover:bg-surface">
              {!compact && (cover
                ? <img src={backend.imageUrl(cover)} alt="" loading="lazy" className="aspect-video w-24 rounded bg-muted object-cover" />
                : <span className="grid aspect-video w-24 place-items-center rounded bg-muted"><FileText className="size-5 text-muted-foreground" strokeWidth={1.5} aria-hidden /></span>)}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{d.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{compact ? ago(d.updatedAt) : [typeName(d.typeId), d.projectName].filter(Boolean).join(' in ')}</span>
              </span>
              {!compact && <span className="text-xs text-muted-foreground">{ago(d.updatedAt)}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
