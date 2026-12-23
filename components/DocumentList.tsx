'use client';

import type { Content } from '@/types';
import { ago } from '@/lib/format';

/** Titles only, for many small things. What people came for is shown with `DocumentCards`. */
export function DocumentList({ documents, onOpen }: { documents: Content[]; onOpen: (d: Content) => void }) {
  return (
    <ul className="divide-y border-y">
      {documents.map((d) => (
        <li key={d.id}>
          <button type="button" onClick={() => onOpen(d)} className="block w-full py-3 pr-2 text-left hover:bg-surface">
            <span className="block truncate font-medium">{d.title}</span>
            <span className="block truncate text-xs text-muted-foreground">{ago(d.updatedAt)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
