'use client';

import { useMemo, useState } from 'react';
import type { Content } from '@/types';
import { CATEGORIES, CONTENT_TYPES, type ContentType } from '@/lib/ai/contentTypes';
import { draftRequest, estimateCost } from '@/lib/ai/write';
import { useApp } from '@/lib/app';
import { backend } from '@/lib/backend';
import { toSources } from '@/lib/citations';
import { count, usd } from '@/lib/format';
import { modelName, shortModel } from '@/lib/models';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { Cited } from '../Cited';
import { DocumentList } from '../DocumentList';
import { DocumentView } from '../DocumentView';
import { VideoDialog, type Moment } from '../VideoDialog';
import { Button } from '../ui/button';
import { Busy, Field, Notice } from '../ui/misc';
import { Textarea } from '../ui/textarea';
import { FormatArt } from './FormatArt';

/** Typical answer length in tokens, for the price shown beforehand. */
const LENGTH: Record<ContentType['category'], number> = { report: 6000, academic: 3000, article: 3000, social: 1000 };

export function Write() {
  const ws = useWorkspace();
  const { key, textModel, textModelId } = useApp();
  const [type, setType] = useState(CONTENT_TYPES[0]);
  const [instructions, setInstructions] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [moment, setMoment] = useState<Moment | null>(null);
  const { projectId, context, transcripts, selected } = ws;
  const docs = useLoad<Content[]>(() => (projectId ? backend.contents(projectId) : Promise.resolve([])), [projectId]);

  const reading = selected.some((v) => (transcripts[v.id]?.status ?? 'loading') === 'loading');
  const missing = selected.filter((v) => transcripts[v.id]?.status === 'error').length;
  const estimate = useMemo(
    () => (textModel && !reading ? estimateCost(draftRequest(context(), type), textModel, LENGTH[type.category]) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- context() reads the live workspace; transcripts and selected say when it changed
    [context, transcripts, selected, textModel, type, reading],
  );

  if (open) return <DocumentView id={open} backLabel="Back to writing" onBack={() => { setOpen(null); void docs.reload(); }} />;
  if (ws.draft) {
    return (
      <div className="mx-auto max-w-[72ch] space-y-6">
        <div className="sticky top-4 z-10"><Busy action={<Button size="sm" variant="outline" onClick={ws.stopWriting}>Stop and keep</Button>}>Writing your {ws.draft.type.name.toLowerCase()}</Busy></div>
        <Cited markdown={ws.draft.text} sources={toSources(selected)} onOpen={setMoment} />
        <VideoDialog moment={moment} onClose={() => setMoment(null)} />
      </div>
    );
  }
  const write = async () => {
    const saved = await ws.write(type, instructions.trim() || undefined);
    await docs.reload();
    if (saved) setOpen(saved.id);
  };
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div role="radiogroup" aria-label="What to write" className="space-y-8">
        {CATEGORIES.map((c) => (
          <section key={c.label}>
            <h2 className="mb-3 text-base">{c.label}</h2>
            <div className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4">
              {c.types.map((t) => (
                <label key={t.id} className="group relative cursor-pointer">
                  <input type="radio" name="type" className="peer sr-only" checked={t.id === type.id} onChange={() => setType(t)} />
                  <span className="block overflow-hidden rounded-lg bg-surface ring-1 ring-border transition-colors ring-inset group-hover:bg-accent peer-checked:bg-accent peer-checked:ring-2 peer-checked:ring-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
                    <span className="block translate-y-1 transition-transform group-hover:translate-y-0 group-has-checked:translate-y-0"><FormatArt id={t.id} /></span>
                  </span>
                  <span className="mt-2 block font-medium peer-checked:text-primary">{t.name}</span>
                  <span className="block text-xs text-muted-foreground">{t.description}</span>
                </label>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className="space-y-8 lg:sticky lg:top-6">
        <section className="space-y-4 rounded-xl border bg-surface p-4">
          <div>
            <h2 className="text-base">{type.name}</h2>
            <p className="text-muted-foreground">{type.description}, from {count(selected.length, 'video')}.</p>
            <ul aria-label="Videos it draws on" className="mt-3 grid grid-cols-4 gap-1.5">
              {(selected.length > 4 ? selected.slice(0, 3) : selected).map((v) => (
                <li key={v.id}>
                  <button type="button" title={v.title} aria-label={`Play ${v.title}`} onClick={() => setMoment({ videoId: v.id, title: v.title })} className="block aspect-video w-full overflow-hidden rounded bg-muted hover:opacity-80">
                    <img src={v.thumbnail} alt="" className="size-full object-cover" />
                  </button>
                </li>
              ))}
              {selected.length > 4 && <li className="grid place-items-center rounded bg-muted text-xs text-muted-foreground">+{selected.length - 3}</li>}
            </ul>
          </div>
          <Field label="Instructions" htmlFor="instructions" hint="Optional. Your profile and writing style from Settings already apply.">
            <Textarea id="instructions" rows={4} className="bg-background" placeholder="Audience, angle, length" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
          </Field>
          {missing > 0 && <Notice>{missing === 1 ? 'One video has' : `${missing} videos have`} no transcript, so only its title and description will be used.</Notice>}
          <Button className="w-full" disabled={!key.present || reading} onClick={() => void write()}>{reading ? 'Waiting for the captions' : `Write ${type.name.toLowerCase().replace(/^x /, 'X ').replace(/^linkedin/, 'LinkedIn').replace(/^instagram/, 'Instagram')}`}</Button>
          <p className="text-xs text-muted-foreground">
            {key.present ? <>With {textModel ? modelName(textModel) : shortModel(textModelId)}{estimate !== null && <>, about {usd(estimate)}</>}</> : 'Needs an OpenRouter key, in Settings.'}
          </p>
        </section>
        {!!docs.data?.length && (
          <section>
            <h2 className="mb-2 text-base">Written in this project</h2>
            <DocumentList documents={docs.data} onOpen={setOpen} compact />
          </section>
        )}
      </div>
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
    </div>
  );
}
