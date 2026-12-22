'use client';

import { useMemo, useState } from 'react';
import type { Content } from '@/types';
import { CATEGORIES, CONTENT_TYPES, type ContentType } from '@/lib/ai/contentTypes';
import { draftRequest, estimateCost } from '@/lib/ai/write';
import { useApp } from '@/lib/app';
import { backend } from '@/lib/backend';
import { toSources } from '@/lib/citations';
import { usd } from '@/lib/format';
import { shortModel } from '@/lib/models';
import { cn } from '@/lib/utils';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { Cited } from '../Cited';
import { DocumentList } from '../DocumentList';
import { DocumentView } from '../DocumentView';
import { TranscriptDialog, type Moment } from '../TranscriptDialog';
import { Button } from '../ui/button';
import { Busy, Field, Notice } from '../ui/misc';
import { Textarea } from '../ui/textarea';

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
        <TranscriptDialog moment={moment} onClose={() => setMoment(null)} />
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
      <div className="space-y-6">
        <div role="radiogroup" aria-label="What to write" className="space-y-6">
          {CATEGORIES.map((c) => (
            <section key={c.label}>
              <h2 className="mb-2 text-base">{c.label}</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {c.types.map((t) => (
                  <label key={t.id} className={cn('cursor-pointer rounded-md border px-4 py-3 hover:border-input has-focus-visible:outline-2 has-focus-visible:outline-ring', t.id === type.id && 'border-primary bg-accent hover:border-primary')}>
                    <input type="radio" name="type" className="sr-only" checked={t.id === type.id} onChange={() => setType(t)} />
                    <span className="block font-medium">{t.name}</span>
                    <span className="block text-xs text-muted-foreground">{t.description}</span>
                  </label>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
      <div className="space-y-8 lg:sticky lg:top-6">
        <section className="space-y-4 rounded-xl border bg-surface p-4">
          <h2 className="text-base">{type.name}</h2>
          <Field label="Instructions" htmlFor="instructions" hint="Optional. Your profile and writing style from Settings already apply.">
            <Textarea id="instructions" rows={4} className="bg-background" placeholder="Audience, angle, length" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
          </Field>
          {missing > 0 && <Notice>{missing === 1 ? 'One video has' : `${missing} videos have`} no transcript, so only its title and description will be used.</Notice>}
          <Button className="w-full" disabled={!key.present || reading} onClick={() => void write()}>{reading ? 'Waiting for the captions' : `Write ${type.name.toLowerCase().replace(/^x /, 'X ').replace(/^linkedin/, 'LinkedIn').replace(/^instagram/, 'Instagram')}`}</Button>
          <p className="text-xs text-muted-foreground">
            {key.present ? <>With {textModel?.name ?? shortModel(textModelId)}{estimate !== null && <>, about {usd(estimate)}</>}</> : 'Needs an OpenRouter key, in Settings.'}
          </p>
        </section>
        {!!docs.data?.length && (
          <section>
            <h2 className="mb-2 text-base">Written in this project</h2>
            <DocumentList documents={docs.data} onOpen={setOpen} compact />
          </section>
        )}
      </div>
    </div>
  );
}
