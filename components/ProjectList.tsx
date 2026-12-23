'use client';

import Link from 'next/link';
import { MoreHorizontal } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import type { Project } from '@/types';
import { backend, errorMessage } from '@/lib/backend';
import { ago, count, usd } from '@/lib/format';
import { useWorkspace } from '@/lib/workspace';
import { Button } from './ui/button';
import { ConfirmDialog } from './ui/confirm-dialog';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Input } from './ui/input';

export function ProjectList({ projects, onChange }: { projects: Project[]; onChange: () => Promise<void> }) {
  const ws = useWorkspace();
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [renaming, setRenaming] = useState<Project | null>(null);

  const rename = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name')).trim();
    if (!name || !renaming) return;
    try {
      if (ws.projectId === renaming.id) await ws.rename(name);
      else await backend.updateProject(renaming.id, { name });
      await onChange();
      setRenaming(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <>
      <ul className="divide-y border-y">
        {projects.map((p) => (
          <li key={p.id} className="group relative flex items-center gap-4 py-3 pr-2 hover:bg-surface">
            <span className="flex w-32 shrink-0 -space-x-14">
              {p.videos.slice(0, 3).map((v) => (
                <img key={v.id} src={v.thumbnail} alt="" loading="lazy" className="aspect-video w-20 rounded border-2 border-background bg-muted object-cover" />
              ))}
              {!p.videos.length && <span className="aspect-video w-20 rounded bg-muted" />}
            </span>
            <div className="min-w-0 flex-1">
              {/* The link covers the row; the menu sits above it. */}
              <Link href={`/workspace?project=${p.id}`} className="block truncate font-medium after:absolute after:inset-0">{p.name}</Link>
              <p className="text-xs text-muted-foreground">
                {[count(p.videos.length, 'video'), p.messageCount > 0 && count(p.messageCount, 'message'), p.contentCount > 0 && count(p.contentCount, 'document')].filter(Boolean).join(', ')}
              </p>
            </div>
            <span className="w-32 text-right text-xs text-muted-foreground">{ago(p.openedAt)}</span>
            <span className="w-20 text-right text-xs text-muted-foreground">{p.cost > 0 ? usd(p.cost) : ''}</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="relative z-10" aria-label={`Options for ${p.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setRenaming(p)}>Rename</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setDeleting(p)} className="text-destructive">Delete</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
      <Dialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader><DialogTitle>Rename project</DialogTitle></DialogHeader>
          <form onSubmit={(e) => void rename(e)} className="space-y-4">
            <Input name="name" aria-label="Project name" defaultValue={renaming?.name} autoFocus maxLength={200} />
            <DialogFooter><Button type="submit">Rename</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleting(null)}
          title={`Delete “${deleting.name}”?`}
          description="Its sources and chat are deleted. Documents you wrote stay in the Library, and its costs stay in Usage."
          confirmLabel="Delete"
          onConfirm={async () => {
            try {
              ws.stopWork(deleting.id);
              await backend.deleteProject(deleting.id);
              if (ws.projectId === deleting.id) ws.close();
              await onChange();
            } catch (e) {
              toast.error(errorMessage(e));
            }
          }}
        />
      )}
    </>
  );
}
