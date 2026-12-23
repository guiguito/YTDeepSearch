'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ClipboardType, Copy, FileType, Globe, History, Replace, Pencil, Printer, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Content, Transcript, Video } from '@/types';
import { savedChecks } from '@/lib/ai/check';
import { CATEGORIES, contentType, typeName } from '@/lib/ai/contentTypes';
import { passageRequest, replaceLines, unfenced, type Lines } from '@/lib/ai/edit';
import { REFINE_PRESETS, refineRequest } from '@/lib/ai/write';
import { useApp } from '@/lib/app';
import { backend, errorMessage, type TextRequest } from '@/lib/backend';
import { useCheck } from '@/lib/checks';
import { plain } from '@/lib/citations';
import { copyRich, documentNote, exportDocx, exportPage, firstHeading, outline, withSources } from '@/lib/export';
import { seen } from '@/lib/documents';
import { ago, dateTime } from '@/lib/format';
import { useJobs } from '@/lib/jobs';
import { cn } from '@/lib/utils';
import { Changes } from './Changes';
import { Checked } from './Checked';
import { Cited, SourceTimelines } from './Cited';
import { copied, exported, ExportMenu } from './ExportMenu';
import { Illustrations } from './Illustrations';
import { Passage } from './Passage';
import { VideoDialog, type Moment } from './VideoDialog';
import { Button } from './ui/button';
import { ConfirmDialog } from './ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Busy, Notice } from './ui/misc';
import { Textarea } from './ui/textarea';

export function DocumentView({ id, onBack, backLabel }: { id: string; onBack: () => void; backLabel: string }) {
  const { settings, textModel, key, refreshCost } = useApp();
  const { auto: check } = useCheck();
  const { writing, convert, stop: stopJob } = useJobs();
  const [doc, setDoc] = useState<Content | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  /** The whole text as it is being rewritten. `part`: only one passage of it is. */
  const [revising, setRevising] = useState<{ text: string; part: boolean } | null>(null);
  const [comparing, setComparing] = useState(false);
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

  useEffect(() => seen(id), [id]);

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
      setComparing(false);
      toast.success(`Saved as version ${saved.version}`);
      return true;
    } catch (e) {
      toast.error('Not saved', { description: errorMessage(e) });
    }
  };
  /** `put`: where what the model writes goes in the document. */
  const rewrite = async (note: string, part: boolean, prepare: () => Promise<TextRequest>, put: (text: string) => string) => {
    const abort = (stop.current = new AbortController());
    setComparing(false);
    setRevising({ text: doc.content, part });
    try {
      const request = await prepare();
      const r = abort.signal.aborted ? null : await backend.generate(request, { signal: abort.signal, onText: (t) => t.trim() && setRevising({ text: put(t), part }) });
      const text = r?.text.trim() ? put(unfenced(r.text)) : '';
      if (!r || r.cancelled) toast.info('Stopped. The document is unchanged.');
      else if (r.truncated) toast.error('The revision was cut off by the model’s length limit, so it was not saved.', { description: 'Ask for something shorter, or pick a model with a longer output.' });
      else if (!text || text === doc.content) toast.info('Nothing changed. Try saying it differently.');
      else {
        setChange('');
        check(text, doc.sources, doc.projectId);
        if (await save(text, note.length > 60 ? `${note.slice(0, 57)}…` : note)) setComparing(true);
      }
    } catch (e) {
      toast.error('The document is unchanged', { description: errorMessage(e) });
    }
    setRevising(null);
    void refreshCost();
  };
  const refine = (instruction: string, label = instruction) => rewrite(label, false, async () => {
    const found = await Promise.allSettled(doc.sources.map((s) => backend.transcript(s.videoId)));
    const transcripts: Record<string, Transcript | undefined> = {};
    found.forEach((r) => { if (r.status === 'fulfilled') transcripts[r.value.videoId] = r.value; });
    const videos = doc.sources.map((s) => ({ ...s, id: s.videoId, description: transcripts[s.videoId]?.video?.description ?? '' }) as unknown as Video);
    return refineRequest(
      { topic: doc.topic, videos, transcripts, settings, modelContext: textModel?.context ?? 0, projectId: doc.projectId },
      typeName(doc.typeId), doc.content, instruction,
    );
  }, (text) => text);
  const edit = (lines: Lines, instruction: string, label: string) =>
    void rewrite(`${label}, one passage`, true, () => passageRequest(doc, lines, instruction, settings), (text) => replaceLines(doc.content, lines, text));
  const cover = doc.images.find((i) => i.id === doc.coverId);
  const busy = revising !== null;
  const titled = firstHeading(doc.content) === doc.title ? 'titled' : undefined;
  const post = contentType(doc.typeId)?.category === 'social';
  const making = writing.convert?.from === id ? writing.convert : null;
  const previous = doc.versions.find((v) => v.version === doc.version - 1);
  const compared = comparing && !busy && editing === null ? previous : undefined;
  const sections = busy || compared || editing !== null ? [] : outline(doc.content);

  return (
    <article ref={top} className="mx-auto w-full max-w-6xl px-8 pb-10 print:block">
      <div className="no-print sticky top-0 z-10 -mx-8 mb-8 flex flex-wrap items-center gap-2 border-b bg-background px-8 py-3">
        <Button variant="ghost" size="sm" className="-ml-2.5 max-w-72" onClick={onBack}><ArrowLeft /><span className="truncate">{backLabel}</span></Button>
        <span className="flex-1" />
        {editing === null ? (
          <>
            <Button variant="outline" size="sm" disabled={busy} aria-label="Edit" onClick={() => setEditing(doc.content)}><Pencil /><span className="max-lg:hidden">Edit</span></Button>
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
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="sm" disabled={busy || !key.present || !!writing.convert} title={key.present ? undefined : 'Needs an OpenRouter key, in Settings'}><Replace />Turn into</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {CATEGORIES.map((c) => (
                  <div key={c.label} role="group" aria-label={c.label}>
                    <DropdownMenuLabel className="text-xs text-muted-foreground">{c.label}</DropdownMenuLabel>
                    {c.types.filter((t) => t.id !== doc.typeId).map((t) => <DropdownMenuItem key={t.id} onSelect={() => void convert(doc, t)}>{t.name}</DropdownMenuItem>)}
                  </div>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {/* A post goes out as it reads. Anything else takes its links to the videos along. */}
            <Button variant="outline" size="sm" aria-label="Copy" disabled={busy} onClick={() => copied(post ? navigator.clipboard.writeText(plain(doc.content)) : copyRich(withSources(doc)))}><Copy /><span className="max-lg:hidden">Copy</span></Button>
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

      {making ? (
        <section aria-label={`New ${making.label}`} className="mx-auto max-w-[72ch] space-y-6">
          <div className="sticky top-16 z-10"><Busy action={<Button size="sm" variant="outline" onClick={() => stopJob('convert')}>Stop and keep</Button>}>Turning this into a new document: {making.label}. You can leave this page.</Busy></div>
          <Cited markdown={making.text} sources={making.sources} onOpen={setMoment} />
        </section>
      ) : <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] print:block">
        <div className="min-w-0">
          <Title key={doc.id + doc.title} doc={doc} onRenamed={load} onCompare={previous && !compared && !busy && editing === null ? () => setComparing(true) : undefined} />
          {editing !== null ? (
            <Textarea aria-label="Document text, in Markdown" value={editing} onChange={(e) => setEditing(e.target.value)} className="min-h-[65vh] max-w-[80ch] font-mono text-[0.85rem] leading-6" />
          ) : (
            <>
              {busy && <div className="sticky top-16 z-10 mb-6"><Busy action={<Button size="sm" variant="outline" onClick={() => stop.current?.abort()}>Stop</Button>}>{revising.part ? 'Changing this passage.' : 'Revising.'} The current version stays until this is done.</Busy></div>}
              {cover && !compared && (!busy || revising.part) && <img src={backend.imageUrl(cover)} alt="" className="mb-8 aspect-video w-full max-w-[72ch] rounded-lg object-cover" />}
              {compared ? (
                <div className={titled}><Changes before={compared.content} after={doc.content} version={compared.version} sources={doc.sources} busy={busy} onOpen={setMoment} onUndo={() => void save(compared.content, `Restored version ${compared.version}`)} onClose={() => setComparing(false)} /></div>
              ) : (
                <div className="relative">
                  <div ref={body} className={titled}>{busy
                    ? <Cited markdown={revising.text} sources={doc.sources} onOpen={setMoment} />
                    : <Checked markdown={doc.content} sources={doc.sources} projectId={doc.projectId} onOpen={setMoment} />}</div>
                  {!busy && key.present && <Passage key={doc.version} body={body} onChange={edit} />}
                </div>
              )}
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
                    {REFINE_PRESETS.map((p) => <Button key={p.label} size="sm" variant="secondary" disabled={busy} onClick={() => void refine(p.change, p.label)}>{p.label}</Button>)}
                  </div>
                  <form className="space-y-2" onSubmit={(e: FormEvent) => { e.preventDefault(); if (change.trim()) void refine(change.trim()); }}>
                    <Textarea aria-label="What to change" placeholder="Or say what to change" rows={3} value={change} onChange={(e) => setChange(e.target.value)} disabled={busy} />
                    <Button type="submit" size="sm" disabled={busy || !change.trim()}>Revise document</Button>
                  </form>
                  <p className="mt-3 text-xs text-muted-foreground">To change one passage and leave the rest alone, select it in the text.</p>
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
      </div>}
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

function Title({ doc, onRenamed, onCompare }: { doc: Content; onRenamed: () => Promise<void>; onCompare?: () => void }) {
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
      <p className="mt-1 text-muted-foreground">{typeName(doc.typeId)}{doc.projectId && <> in <Link href={`/workspace?project=${doc.projectId}`} className="text-primary hover:underline">{doc.projectName}</Link></>}, updated {ago(doc.updatedAt)}{onCompare && <>. <button type="button" className="text-primary hover:underline" onClick={onCompare}>See what changed</button></>}</p>
    </header>
  );
}

