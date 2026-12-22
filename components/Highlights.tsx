'use client';

import { useRef, useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Highlight } from '@/types';
import { CONTENT_TYPES } from '@/lib/ai/contentTypes';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { highlightNotes, highlightsMarkdown } from '@/lib/export';
import { clock, count } from '@/lib/format';
import { useJobs } from '@/lib/jobs';
import { useLoad } from '@/lib/useLoad';
import { Cited } from './Cited';
import { ExportMenu } from './ExportMenu';
import { VideoDialog, type Moment } from './VideoDialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Busy, Empty, Field, Notice, Select } from './ui/misc';
import { Textarea } from './ui/textarea';

export function Highlights() {
  const { key } = useApp();
  const { writing, failed, stop, writeHighlights } = useJobs();
  const { data, error, reload } = useLoad(() => backend.highlights(), []);
  const [query, setQuery] = useState('');
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [type, setType] = useState(CONTENT_TYPES[0]);
  const [instructions, setInstructions] = useState('');
  const [moment, setMoment] = useState<Moment | null>(null);
  const undoing = useRef(false);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return null;
  if (!data.length) {
    return <Empty icon={Bookmark} title="No highlights yet">While watching, point at a line of the transcript and press its bookmark. You can add a note, and later write from what you kept.</Empty>;
  }
  if (writing.highlights) {
    return (
      <div className="mx-auto max-w-[72ch] space-y-6">
        <Busy action={<Button size="sm" variant="outline" onClick={() => stop('highlights')}>Stop and keep</Button>}>Writing your {writing.highlights.label.toLowerCase()}</Busy>
        <Cited markdown={writing.highlights.text} sources={writing.highlights.sources} onOpen={setMoment} />
      </div>
    );
  }
  const q = query.trim().toLowerCase();
  const shown = data.filter((h) => `${h.text} ${h.note} ${h.video.title} ${h.video.channelName}`.toLowerCase().includes(q));
  const chosen = shown.filter((h) => !left.has(h.id));
  const videos = [...new Map(shown.map((h) => [h.videoId, h.video])).values()];

  const note = async (h: Highlight, text: string) => {
    if (text === h.note) return;
    try {
      await backend.noteHighlight(h.id, text);
      await reload();
    } catch (e) {
      toast.error('The note was not saved', { description: errorMessage(e) });
    }
  };
  const remove = async (h: Highlight) => {
    try {
      await backend.deleteHighlight(h.id);
      await reload();
      toast('Highlight deleted', { action: { label: 'Undo', onClick: () => {
        if (undoing.current) return;
        undoing.current = true;
        void (async () => {
          try {
            const back = await backend.addHighlight(h.videoId, h.start, h.text);
            if (h.note) await backend.noteHighlight(back.id, h.note);
            await reload();
          } catch (e) {
            toast.error(errorMessage(e));
          }
          undoing.current = false;
        })();
      } } });
    } catch (e) {
      toast.error('The highlight was not deleted', { description: errorMessage(e) });
    }
  };
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Input aria-label="Search highlights" placeholder="Search lines, notes and videos" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ExportMenu name="Highlights" disabled={!chosen.length} markdown={() => highlightsMarkdown(chosen)} notes={() => highlightNotes(chosen)} />
        </div>
        {!shown.length && <p className="py-10 text-center text-muted-foreground">No highlight matches “{query}”.</p>}
        {videos.map((v) => (
          <section key={v.id} className="mt-7">
            <h2 className="text-base">{v.title}</h2>
            <p className="text-xs text-muted-foreground">{v.channelName}</p>
            <ul className="mt-2 divide-y border-y">
              {shown.filter((h) => h.videoId === v.id).sort((a, b) => a.start - b.start).map((h) => (
                <li key={h.id} className="flex items-start gap-3 py-2.5">
                  <input
                    type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" aria-label={`Use in the document: ${h.text}`} checked={!left.has(h.id)}
                    onChange={() => setLeft((s) => { const next = new Set(s); if (!next.delete(h.id)) next.add(h.id); return next; })}
                  />
                  <div className="min-w-0 flex-1">
                    <button type="button" className="flex gap-2 text-left leading-relaxed hover:underline" onClick={() => setMoment({ videoId: v.id, title: v.title, seconds: Math.floor(h.start) })}>
                      <span className="shrink-0 text-moment">{clock(h.start)}</span><span>{h.text}</span>
                    </button>
                    <textarea
                      key={h.note} rows={1} aria-label={`Note on: ${h.text}`} placeholder="Add a note" defaultValue={h.note} maxLength={2000} onBlur={(e) => void note(h, e.target.value.trim())}
                      className="mt-1 block field-sizing-content w-full resize-none rounded-sm bg-transparent text-muted-foreground"
                    />
                  </div>
                  <Button size="icon" variant="ghost" className="size-7" aria-label={`Delete highlight: ${h.text}`} onClick={() => void remove(h)}><Trash2 /></Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section className="space-y-4 rounded-xl border bg-surface p-4 lg:sticky lg:top-6">
        <div>
          <h2 className="text-base">Write from highlights</h2>
          <p className="text-muted-foreground">Uses the {count(chosen.length, 'highlight')} ticked here, your notes and what is said around them.</p>
        </div>
        {failed.highlights && <Notice tone="error">{failed.highlights}</Notice>}
        <Field label="Format" htmlFor="format">
          <Select id="format" className="block w-full" value={type.id} onChange={(e) => setType(CONTENT_TYPES.find((t) => t.id === e.target.value)!)}>
            {CONTENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field label="Instructions" htmlFor="highlight-instructions" hint="Optional.">
          <Textarea id="highlight-instructions" rows={3} className="bg-background" placeholder="Audience, angle, length" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        </Field>
        <Button className="w-full" disabled={!key.present || !chosen.length} onClick={() => void writeHighlights(chosen, type, instructions.trim())}>Write from {count(chosen.length, 'highlight')}</Button>
        {!key.present && <p className="text-xs text-muted-foreground">Needs an OpenRouter key, in Settings.</p>}
      </section>
      {/* Lines can be marked in there too. */}
      <VideoDialog moment={moment} onClose={() => { setMoment(null); void reload(); }} />
    </div>
  );
}
