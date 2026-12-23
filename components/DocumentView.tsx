'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ClipboardType, Copy, FileType, Globe, History, Pencil, Printer, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Content, Transcript, Video } from '@/types';
import { savedChecks } from '@/lib/ai/check';
import { contentType, typeName } from '@/lib/ai/contentTypes';
import { REFINE_PRESETS, refineRequest } from '@/lib/ai/write';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { useCheck } from '@/lib/checks';
import { plain } from '@/lib/citations';
import { copyRich, documentNote, exportDocx, exportPage, firstHeading, outline, withSources } from '@/lib/export';
import { ago, dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Checked } from './Checked';
import { Cited, SourceTimelines } from './Cited';
import { copied, exported, ExportMenu } from './ExportMenu';
import { Illustrations } from './Illustrations';
import { VideoDialog, type Moment } from './VideoDialog';
import { Button } from './ui/button';
import { ConfirmDialog } from './ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Busy, Notice } from './ui/misc';
import { Textarea } from './ui/textarea';

export function DocumentView({ id, onBack, backLabel }: { id: string; onBack: () => void; backLabel: string }) {
  const { settings, textModel, key, refreshCost } = useApp();
  const { auto: check } = useCheck();
  const [doc, setDoc] = useState<Content | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [revising, setRevising] = useState<string | null>(null);
  const [change, setChange] = useState('');
  const [deleting, setDeleting] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    try {
      setDoc(await backend.content(id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the document from disk
    void load();
  }, [load]);

  // The page before this one may have been scrolled down.
  const loaded = !!doc;
  useEffect(() => { if (loaded) top.current?.scrollIntoView({ block: 'start' }); }, [loaded]);

  // Leaving with unsaved edits keeps them as a version instead of dropping them.
  const unsaved = useRef<string | null>(null);
  useEffect(() => {
    unsaved.current = editing !== null && doc && editing !== doc.content && editing.trim() ? editing : null;
  }, [editing, doc]);
  useEffect(() => () => {
    if (unsaved.current === null) return;
    backend.saveContent(id, unsaved.current, 'Edited').then(() => toast.success('Your edits were saved'), (e) => toast.error(errorMessage(e)));
  }, [id]);

  if (error) return <div className="p-8"><Notice tone="error" action={<Button size="sm" variant="outline" onClick={onBack}>{backLabel}</Button>}>{error}</Notice></div>;
  if (!doc) return null;

  const save = async (text: string, note: string) => {
    try {
      const saved = await backend.saveContent(id, text, note);
      setDoc(saved);
      setEditing(null);
      toast.success(`Saved as version ${saved.version}`);
    } catch (e) {
      toast.error('Not saved', { description: errorMessage(e) });
    }
  };
  const refine = async (instruction: string) => {
    const abort = (stop.current = new AbortController());
    setRevising('');
    try {
      const found = await Promise.allSettled(doc.sources.map((s) => backend.transcript(s.videoId)));
      const transcripts: Record<string, Transcript | undefined> = {};
      found.forEach((r) => { if (r.status === 'fulfilled') transcripts[r.value.videoId] = r.value; });
      const videos = doc.sources.map((s) => ({ ...s, id: s.videoId, description: transcripts[s.videoId]?.video?.description ?? '' }) as unknown as Video);
      const request = refineRequest(
        { topic: doc.topic, videos, transcripts, settings, modelContext: textModel?.context ?? 0, projectId: doc.projectId },
        typeName(doc.typeId), doc.content, instruction,
      );
      const r = await backend.generate(request, { signal: abort.signal, onText: setRevising });
      if (r.cancelled) toast.info('Stopped. The document is unchanged.');
      else if (r.truncated) toast.error('The revision was cut off by the model’s length limit, so it was not saved.', { description: 'Ask for something shorter, or pick a model with a longer output.' });
      else if (r.text.trim()) {
        setChange('');
        check(r.text, doc.sources, doc.projectId);
        await save(r.text, instruction.length > 60 ? `${instruction.slice(0, 57)}…` : instruction);
      }
    } catch (e) {
      toast.error('The document is unchanged', { description: errorMessage(e) });
    }
    setRevising(null);
    void refreshCost();
  };
  const cover = doc.images.find((i) => i.id === doc.coverId);
  const busy = revising !== null;
  const post = contentType(doc.typeId)?.category === 'social';
  const sections = busy || editing !== null ? [] : outline(doc.content);

  return (
    <article ref={top} className="mx-auto w-full max-w-6xl px-8 pb-10 print:block">
      <div className="no-print sticky top-0 z-10 -mx-8 mb-8 flex flex-wrap items-center gap-2 border-b bg-background px-8 py-3">
        <Button variant="ghost" size="sm" className="-ml-2.5 max-w-72" onClick={onBack}><ArrowLeft /><span className="truncate">{backLabel}</span></Button>
        <span className="flex-1" />
        {editing === null ? (
          <>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditing(doc.content)}><Pencil />Edit</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="sm" disabled={busy}><History />Version {doc.version}</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-80 w-80 overflow-y-auto">
                {doc.versions.map((v) => (
                  <DropdownMenuItem key={v.version} disabled={v.version === doc.version} onSelect={() => void save(v.content, `Restored version ${v.version}`)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{v.version}. {v.note || 'First draft'}</span>
                      <span className="block text-xs text-muted-foreground">{dateTime(v.createdAt)}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">{v.version === doc.version ? 'Current' : 'Restore'}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {/* A post goes out as it reads. Anything else takes its links to the videos along. */}
            <Button variant="outline" size="sm" disabled={busy} onClick={() => copied(post ? navigator.clipboard.writeText(plain(doc.content)) : copyRich(withSources(doc)))}><Copy />Copy</Button>
            <ExportMenu name={doc.title} disabled={busy} markdown={() => withSources(doc)} notes={() => [documentNote(doc)]}>
              <DropdownMenuItem onSelect={() => copied(navigator.clipboard.writeText(plain(doc.content)))}><ClipboardType />Copy without citations</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void exported(exportDocx(doc))}><FileType />Word document</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void exported(savedChecks(doc.content, doc.sources).then((c) => exportPage(doc, c.verdicts)))}><Globe />Web page</DropdownMenuItem>
              {/* After the menu has closed, or it would be printed too. */}
              <DropdownMenuItem onSelect={() => setTimeout(() => backend.print().catch((e) => toast.error(errorMessage(e))), 250)}><Printer />PDF or print</DropdownMenuItem>
            </ExportMenu>
            <Button variant="ghost" size="icon" aria-label="Delete document" disabled={busy} onClick={() => setDeleting(true)}><Trash2 /></Button>
          </>
        ) : (
          <>
            <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>Discard changes</Button>
            <Button size="sm" disabled={!editing.trim() || editing === doc.content} onClick={() => void save(editing, 'Edited')}>Save changes</Button>
          </>
        )}
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] print:block">
        <div className="min-w-0">
          <Title key={doc.id + doc.title} doc={doc} onRenamed={load} />
          {editing !== null ? (
            <Textarea aria-label="Document text, in Markdown" value={editing} onChange={(e) => setEditing(e.target.value)} className="min-h-[65vh] max-w-[80ch] font-mono text-[0.85rem] leading-6" />
          ) : (
            <>
              {busy && <Busy action={<Button size="sm" variant="outline" onClick={() => stop.current?.abort()}>Stop</Button>}>Revising. The current version stays until this is done.</Busy>}
              {cover && !busy && <img src={backend.imageUrl(cover)} alt="" className="mb-8 aspect-video w-full max-w-[72ch] rounded-lg object-cover" />}
              <div ref={body} className={cn(busy && 'mt-6', !busy && firstHeading(doc.content) === doc.title && 'titled')}>{busy
                ? <Cited markdown={revising || doc.content} sources={doc.sources} onOpen={setMoment} />
                : <Checked markdown={doc.content} sources={doc.sources} projectId={doc.projectId} onOpen={setMoment} />}</div>
              {!busy && <Illustrations content={doc} onChange={load} />}
            </>
          )}
        </div>
        <aside className="space-y-8 lg:sticky lg:top-20 lg:-mr-3 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-3 lg:pb-2 print:mt-8">
          {sections.length > 2 && (
            <nav aria-label="Sections" className="no-print max-lg:hidden">
              <h2 className="mb-1.5 text-base">In this document</h2>
              <ol>
                {sections.map((s, i) => (
                  <li key={i}><button type="button" onClick={() => body.current?.querySelectorAll('.doc h2')[i]?.scrollIntoView({ block: 'start' })} className="-ml-2 w-full rounded-md px-2 py-1 text-left text-muted-foreground hover:bg-accent hover:text-foreground">{s}</button></li>
                ))}
              </ol>
            </nav>
          )}
          {editing === null && (
            <section className="no-print">
              <h2 className="mb-2 text-base">Revise</h2>
              {key.present ? (
                <>
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {REFINE_PRESETS.map((p) => <Button key={p.label} size="sm" variant="secondary" disabled={busy} onClick={() => void refine(p.change)}>{p.label}</Button>)}
                  </div>
                  <form className="space-y-2" onSubmit={(e: FormEvent) => { e.preventDefault(); if (change.trim()) void refine(change.trim()); }}>
                    <Textarea aria-label="What to change" placeholder="Or say what to change" rows={3} value={change} onChange={(e) => setChange(e.target.value)} disabled={busy} />
                    <Button type="submit" size="sm" disabled={busy || !change.trim()}>Revise document</Button>
                  </form>
                </>
              ) : <p className="text-muted-foreground">Add an OpenRouter key in Settings to revise with AI.</p>}
            </section>
          )}
          {doc.sources.length > 0 && (
            <section>
              <h2 className="mb-3 text-base">Sources</h2>
              <SourceTimelines markdown={doc.content} sources={doc.sources} onOpen={setMoment} />
            </section>
          )}
        </aside>
      </div>
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this document?"
        description="Its versions and illustrations are deleted too. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await backend.deleteContent(id);
            onBack();
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
      />
    </article>
  );
}

function Title({ doc, onRenamed }: { doc: Content; onRenamed: () => Promise<void> }) {
  const [title, setTitle] = useState(doc.title);
  const commit = async () => {
    const next = title.trim();
    if (!next || next === doc.title) return setTitle(doc.title);
    try {
      await backend.renameContent(doc.id, next);
      await onRenamed();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <header className="no-print mb-6 max-w-[72ch]">
      {/* The hidden copy gives the field its height, so long titles wrap instead of being cut. */}
      <div className="-ml-3 grid text-2xl leading-tight font-semibold tracking-tight *:col-start-1 *:row-start-1 *:rounded-md *:border *:border-transparent *:px-3 *:py-1">
        <span aria-hidden className="invisible break-words whitespace-pre-wrap">{title || ' '}</span>
        <textarea
          aria-label="Title"
          rows={1}
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
          onBlur={() => void commit()}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
          className="resize-none overflow-hidden bg-transparent hover:border-input"
        />
      </div>
      <p className="mt-1 text-muted-foreground">{typeName(doc.typeId)}{doc.projectId && <> in <Link href={`/workspace?project=${doc.projectId}`} className="text-primary hover:underline">{doc.projectName}</Link></>}, updated {ago(doc.updatedAt)}</p>
    </header>
  );
}

