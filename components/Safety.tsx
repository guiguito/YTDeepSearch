'use client';

import { useState } from 'react';
import { backend, errorMessage } from '@/lib/backend';
import { ago, dateTime, megabytes } from '@/lib/format';
import { OUTSIDE, useLoad } from '@/lib/useLoad';
import type { Deleted } from '@/types';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { ConfirmDialog } from './ui/confirm-dialog';
import { Notice } from './ui/misc';

/** What the app keeps by itself: a backup for every day, and what was deleted lately. */
export function AutomaticBackups({ onRestore }: { onRestore: (name: string) => void }) {
  const { data } = useLoad(() => backend.backups(), [], true);
  if (!data) return null;
  return (
    <div>
      <h3 className="text-sm">Automatic backups</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">Made each day you open the app. The last seven stay on this computer, so save one to another disk now and then too.</p>
      {data.error && <Notice tone="error" className="mt-2">The last automatic backup failed. {data.error}</Notice>}
      {!!data.saved.length && (
        <ul aria-label="Automatic backups" className="mt-1 max-h-50 divide-y overflow-y-auto">
          {data.saved.map((b) => (
            <li key={b.name} className="flex items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1">{dateTime(b.at)}{/before restoring/.test(b.name) && ', before a restore'}</span>
              <span className="text-xs text-muted-foreground">{megabytes(b.size)}</span>
              <Button size="sm" variant="ghost" aria-label={`Restore the backup of ${dateTime(b.at)}`} onClick={() => onRestore(b.name)}>Restore</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const KIND: Record<Deleted['kind'], string> = { document: 'Document', project: 'Project', chat: 'Chat in', illustration: 'Illustration in' };

export function RecentlyDeleted() {
  const { data, reload } = useLoad(() => backend.deleted(), [], true);
  const [emptying, setEmptying] = useState(false);
  if (!data?.length) return null;
  const act = async (work: Promise<unknown>, done: string) => {
    try {
      await work;
      window.dispatchEvent(new Event(OUTSIDE));
      toast.success(done);
    } catch (e) {
      toast.error('Nothing was changed', { description: errorMessage(e) });
    }
    await reload();
  };
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm">Recently deleted</h3>
        <Button size="sm" variant="ghost" onClick={() => setEmptying(true)}>Delete for good</Button>
      </div>
      <p className="text-xs text-muted-foreground">Kept for 30 days.</p>
      <ul aria-label="Recently deleted" className="mt-1 max-h-50 divide-y overflow-y-auto">
        {data.map((d) => (
          <li key={d.id} className="flex items-center gap-3 py-1.5">
            <span className="min-w-0 flex-1 truncate"><span className="text-muted-foreground">{KIND[d.kind]}</span> {d.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{ago(d.deletedAt)}</span>
            <Button size="sm" variant="ghost" aria-label={`Bring back ${d.title}`} onClick={() => void act(backend.bringBack(d.id), 'It is back')}>Bring back</Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={emptying} onOpenChange={setEmptying} title="Delete these for good?" description="They can’t be brought back after this. Backups made before today may still hold them."
        confirmLabel="Delete for good" onConfirm={() => act(backend.emptyDeleted(), 'Deleted for good')}
      />
    </div>
  );
}
