'use client';

import type { ReactNode } from 'react';
import { ClipboardType, Copy, Download, FileText, NotebookPen } from 'lucide-react';
import { toast } from 'sonner';
import { backend, errorCode, errorMessage, type Note } from '@/lib/backend';
import { copyRich, fileName } from '@/lib/export';
import { count } from '@/lib/format';
import { Button } from './ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu';

export const copied = (work: Promise<void>) => void work.then(() => toast.success('Copied'), () => toast.error('Copying was refused'));

export async function exported(work: Promise<boolean>) {
  try {
    if (await work) toast.success('File saved');
  } catch (e) {
    toast.error('The file was not saved', { description: errorMessage(e) });
  }
}

/** Asks for a folder the first time, and again when it is gone. */
async function saveNotes(notes: Note[]) {
  try {
    const saved = await backend.saveNotes(notes).catch(async (e) => {
      if (errorCode(e) !== 'no_folder') throw e;
      return (await backend.chooseNotesDir()) ? backend.saveNotes(notes) : null;
    });
    if (!saved) return;
    const beside = saved.filter((s) => s.beside).length;
    toast.success(saved.length === 1 ? `Saved as ${saved[0].name}` : `${count(saved.length, 'note')} saved`, {
      description: beside ? 'You had changed the earlier version, so it was left alone and this is a new note.' : undefined,
      action: { label: 'Show', onClick: () => void backend.showNote(notes[0].key).catch((e) => toast.error(errorMessage(e))) },
    });
  } catch (e) {
    toast.error('Nothing was saved to your notes', { description: errorMessage(e) });
  }
}

/** Every way out of the app that highlights and documents share. `children`: the ones only documents have. */
export function ExportMenu({ markdown, notes, name, disabled, children }: { markdown: () => string; notes: () => Note[]; name: string; disabled?: boolean; children?: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="outline" size="sm" disabled={disabled}><Download />Export</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="[&_svg]:mr-2 [&_svg]:size-4">
        <DropdownMenuItem onSelect={() => void saveNotes(notes())}><NotebookPen />Save to notes folder</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => copied(copyRich(markdown()))}><ClipboardType />Copy for Notion or Docs</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => copied(navigator.clipboard.writeText(markdown()))}><Copy />Copy as Markdown</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void exported(backend.saveFile(`${fileName(name)}.md`, new Blob([markdown()], { type: 'text/markdown' })))}><FileText />Markdown file</DropdownMenuItem>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
