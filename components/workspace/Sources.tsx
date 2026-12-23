'use client';

import { useState } from 'react';
import { Check, FileText, Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Filters, Video } from '@/types';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { languageName, misheard } from '@/lib/captions';
import { arrange, narrowed, NO_FILTERS } from '@/lib/filters';
import { count, hoursMinutes, parseDuration } from '@/lib/format';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace, type Group, type Phase } from '@/lib/workspace';
import { SpeechButton } from '../SpeechButton';
import { isListLink, isVideoLink, SearchBox } from '../SearchBox';
import { VideoDialog, type Moment } from '../VideoDialog';
import { Button } from '../ui/button';
import { Busy, Notice, Select } from '../ui/misc';
import { Skeleton } from '../ui/skeleton';
import { Thumb, VideoRow } from '../VideoRow';

/** Captions are read a few at a time, so a whole channel would keep YouTube busy for long. */
const ADD_AT_ONCE = 50;

const PHASES: Record<Exclude<Phase, 'idle'>, string> = {
  planning: 'Planning searches for your topic',
  searching: 'Searching YouTube',
  choosing: 'Comparing the results to pick the best videos',
};

const CHOICES: { [K in keyof Filters]: [label: string, options: Record<Filters[K], string>] } = {
  length: ['Length', { '': 'Any length', short: 'Under 4 minutes', medium: '4 to 20 minutes', long: 'Over 20 minutes' }],
  date: ['Date', { '': 'Any date', week: 'This week', month: 'This month', year: 'This year' }],
  sort: ['Order', { '': 'Best match first', views: 'Most viewed first', newest: 'Newest first' }],
};

export function Sources({ onNext }: { onNext: () => void }) {
  const ws = useWorkspace();
  const { key } = useApp();
  const [moment, setMoment] = useState<Moment | null>(null);
  const [adding, setAdding] = useState(false);
  const library = useLoad(async () => new Set((await backend.libraryVideos()).map((v) => v.id)), [ws.projectId, ws.groups.length]);
  const known = (id: string) => !!library.data?.has(id) || ws.transcripts[id]?.status === 'ready';
  const play = (v: Video) => setMoment({ videoId: v.id, title: v.title });

  const search = async (text: string) => {
    const list = isListLink(text);
    if (!list && !isVideoLink(text)) return ws.search(text);
    setAdding(true);
    try {
      if (list) await ws.addList(text);
      else ws.add(await backend.video(text));
    } catch (e) {
      toast.error(list ? 'The list could not be opened' : 'The video was not added', { description: errorMessage(e) });
    }
    setAdding(false);
  };
  const seconds = ws.selected.reduce((n, v) => n + parseDuration(v.duration), 0);

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0">
        <SearchBox label="Search for more videos" placeholder="Search, or paste a video, playlist or channel link" action={adding ? 'Adding' : 'Search'} disabled={adding} onSearch={(t) => void search(t)} />
        {ws.phase !== 'idle' && (
          <div className="mt-4"><Busy action={<Button size="sm" variant="outline" onClick={ws.stopSearch}>Stop</Button>}>{PHASES[ws.phase]}</Busy></div>
        )}
        {ws.notice && <Notice className="mt-4">{ws.notice}</Notice>}
        {ws.related.length > 0 && (
          <section className="mt-5">
            <h2 className="mb-2 text-sm">Go further</h2>
            <ul className="flex flex-wrap gap-1.5">
              {ws.related.map((r) => (
                <li key={r.query}><Button size="sm" variant="secondary" title={r.reason} onClick={() => void ws.search(r.query, r.reason)}>{r.query}</Button></li>
              ))}
            </ul>
          </section>
        )}
        {ws.groups.length > 0 && (
          <div role="group" aria-label="Filter the results" className="mt-5 flex flex-wrap items-center gap-2">
            {(Object.keys(CHOICES) as (keyof Filters)[]).map((k) => (
              <Select key={k} aria-label={CHOICES[k][0]} value={ws.filters[k]} disabled={ws.phase !== 'idle'} onChange={(e) => ws.refine({ [k]: e.target.value })}>
                {Object.entries(CHOICES[k][1]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            ))}
            {narrowed(ws.filters) && <Button size="sm" variant="ghost" disabled={ws.phase !== 'idle'} onClick={() => ws.refine(NO_FILTERS)}>Clear filters</Button>}
          </div>
        )}
        {ws.groups.map((g) => <Results key={g.id} group={g} onPlay={play} known={known} />)}
        {!ws.groups.length && ws.phase === 'idle' && ws.topic && (
          <p className="mt-6 text-muted-foreground">
            <button type="button" className="text-primary underline underline-offset-2" onClick={() => void ws.search(ws.topic)}>Search “{ws.topic}” again</button> to add more videos.
          </p>
        )}
      </div>

      <section aria-label="Selected videos" className="rounded-xl border bg-surface p-4 lg:sticky lg:top-6">
        <h2 className="text-base">{ws.selected.length ? count(ws.selected.length, 'selected video') : 'Selected videos'}</h2>
        {ws.selected.length ? (
          <p className="text-xs text-muted-foreground">{hoursMinutes(seconds)} of video</p>
        ) : (
          <p className="mt-1 text-muted-foreground">Add videos from the results. Their captions are saved on this computer.</p>
        )}
        <ol className="mt-3 divide-y">
          {ws.selected.map((v, i) => {
            const t = ws.transcripts[v.id];
            return (
              <li key={v.id} className="py-3">
                <div className="flex gap-3">
                  <Thumb video={v} onPlay={() => play(v)} className="w-24" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 leading-snug font-medium"><span className="mr-1 text-moment">{i + 1}</span>{v.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{v.channelName}</p>
                  </div>
                  <Button size="icon" variant="ghost" className="-mt-1 -mr-2 size-7" aria-label={`Remove ${v.title}`} onClick={() => ws.remove(v.id)}><X /></Button>
                </div>
                {v.reason && <p className="mt-2 text-xs text-muted-foreground"><span className="font-medium text-foreground">Picked by AI.</span> {v.reason}</p>}
                <div className="mt-2 text-xs">
                  {t?.status === 'ready' && <button type="button" onClick={() => play(v)} className="flex items-center gap-1.5 text-primary hover:underline"><FileText className="size-3.5" aria-hidden />Watch with transcript</button>}
                  {t?.status === 'ready' && misheard(t.data) && <p className="mt-1 text-warning">The captions are in {languageName(t.data.language)}, which looks wrong. <button type="button" className="font-medium underline" onClick={() => play(v)}>Check them</button></p>}
                  {(!t || t.status === 'loading') && <span className="flex items-center gap-1.5 text-muted-foreground"><Loader2 className="size-3.5 animate-spin" aria-hidden />Reading captions</span>}
                  {t?.status === 'error' && (
                    <p className="text-warning">{t.message} AI will only see its title and description. <button type="button" className="font-medium underline" onClick={() => ws.retryTranscript(v.id)}>Try again</button></p>
                  )}
                  {t?.status === 'error' && t.code === 'no_captions' && <div className="mt-2"><SpeechButton videoId={v.id} onDone={() => ws.retryTranscript(v.id)} /></div>}
                </div>
              </li>
            );
          })}
        </ol>
        {ws.selected.length > 0 && <Button className="mt-2 w-full" disabled={!key.present} onClick={onNext}>Ask about these videos</Button>}
        {ws.selected.length > 0 && !key.present && <p className="mt-2 text-xs text-muted-foreground">Needs an OpenRouter key, in Settings.</p>}
      </section>
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
    </div>
  );
}

function Results({ group, onPlay, known }: { group: Group; onPlay: (v: Video) => void; known: (id: string) => boolean }) {
  const ws = useWorkspace();
  const selected = new Set(ws.selected.map((v) => v.id));
  const videos = arrange(group.videos, ws.filters, group.list);
  const open = group.list ? videos.filter((v) => !selected.has(v.id)).slice(0, ADD_AT_ONCE) : [];
  return (
    <section className="mt-8">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-lg">{group.query}</h2>
        {open.length > 1 && <Button size="sm" onClick={() => ws.add(...open)}><Plus />{open.length === videos.length ? `Add all ${open.length}` : `Add ${open.length} more`}</Button>}
      </div>
      {group.reason && <p className="text-muted-foreground">{group.reason}</p>}
      <ul className="mt-2 divide-y">
        {videos.map((v) => (
          <VideoRow
            key={v.id}
            video={v}
            onPlay={() => onPlay(v)}
            action={selected.has(v.id)
              ? <Button size="sm" variant="secondary" aria-label={`Remove ${v.title}`} onClick={() => ws.remove(v.id)}><Check />Added</Button>
              : <Button size="sm" variant="outline" aria-label={`Add ${v.title}`} onClick={() => ws.add(v)}><Plus />Add</Button>}
          >
            {known(v.id) && !selected.has(v.id) && <p className="mt-1 text-xs font-medium text-primary">Already in your library</p>}
            {v.description && <p className="mt-1 line-clamp-2 text-muted-foreground">{v.description}</p>}
          </VideoRow>
        ))}
      </ul>
      {group.status === 'loading' && <div aria-label="Loading results" className="space-y-4 py-3">{[0, 1, 2].map((i) => <div key={i} className="flex gap-4"><Skeleton className="aspect-video w-40" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/3" /></div></div>)}</div>}
      {group.status === 'error' && <Notice tone="error" action={<Button size="sm" variant="outline" onClick={() => void ws.more(group.id)}>Try again</Button>}>{group.error}</Notice>}
      {group.status === 'ready' && !videos.length && <p className="py-4 text-muted-foreground">{narrowed(ws.filters) && (!group.list || group.videos.length) ? 'No video matches these filters.' : group.list ? 'This list has no videos that can be watched.' : 'YouTube found nothing for this. Try other words.'}</p>}
      {group.status === 'ready' && group.videos.length > 0 && !group.exhausted && <Button className="mt-2" variant="outline" size="sm" onClick={() => void ws.more(group.id)}>Show more</Button>}
    </section>
  );
}
