'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { Check as Tick, CircleSlash, Loader2, TriangleAlert } from 'lucide-react';
import { Cited } from '@/components/Cited';
import { DocumentCards } from '@/components/DocumentCard';
import { VideoDialog, type Moment } from '@/components/VideoDialog';
import { Button } from '@/components/ui/button';
import { ResearchLimit, useLimit } from '@/components/ResearchLimit';
import { Busy, Field, Notice, Page } from '@/components/ui/misc';
import { Textarea } from '@/components/ui/textarea';
import { MAX_VIDEOS, type ReadVideo } from '@/lib/ai/research';
import { useApp } from '@/lib/app';
import { backend } from '@/lib/backend';
import { toSources } from '@/lib/citations';
import { docHref } from '@/lib/documents';
import { count, usd } from '@/lib/format';
import { useJobs, type Research } from '@/lib/jobs';
import { useLoad } from '@/lib/useLoad';

const STAGES = { searching: 'Deciding what to look for', reading: 'Reading transcripts', writing: 'Writing the report', checking: 'Comparing citations with the transcripts' };
const STATES: Record<ReadVideo['state'], [string, typeof Tick]> = {
  reading: ['Reading', Loader2], read: ['', Tick], nothing: ['Nothing useful on this question', CircleSlash], failed: ['Could not be read', TriangleAlert],
};

export default function ResearchPage() {
  const { research } = useJobs();
  return research?.running ? <Running research={research} /> : <Suspense><Start /></Suspense>;
}

function Start() {
  const router = useRouter();
  const { ai, aiNeeds } = useApp();
  const { research, startResearch, clearResearch } = useJobs();
  /** To try again with the same question. Going deeper starts from its report instead. */
  const failed = research?.deeper ? null : research;
  const [question, setQuestion] = useState(useSearchParams().get('q') ?? failed?.question ?? '');
  const limit = useLimit({ usd: failed?.limit ?? 0.2, videos: failed?.atMost ?? MAX_VIDEOS });
  const past = useLoad(async () => (await backend.contents()).filter((c) => c.typeId === 'deep-research'), []);
  return (
    <Page title="Deep research" description="AI searches YouTube, reads the best videos, looks for gaps, searches again, and writes a cited report. Reading 30 videos takes about four minutes.">
      <div className="max-w-2xl">
        {research?.error && <Notice tone="error" className="mb-6" action={<Button size="sm" variant="outline" onClick={() => { clearResearch(); if (research.deeper) router.push(docHref(research.deeper)); }}>{research.deeper ? 'Back to the report' : 'Dismiss'}</Button>}>{research.error}{research.spent > 0 && ` ${usd(research.spent)} was spent.`}</Notice>}
        <form className="space-y-5" onSubmit={(e: FormEvent) => { e.preventDefault(); if (question.trim()) void startResearch(question.trim(), limit.limit.usd, limit.atMost); }}>
          <Field label="Your question" htmlFor="question" hint="The more precise, the better: who it is for, what you already know, what you need to decide.">
            <Textarea id="question" rows={4} autoFocus maxLength={1000} placeholder="Is a heat pump worth it in an old stone house with radiators?" value={question} onChange={(e) => setQuestion(e.target.value)} />
          </Field>
          <ResearchLimit {...limit} />
          <Button type="submit" size="lg" disabled={!question.trim() || !ai || !limit.ok}>Start research</Button>
          {!ai && <p className="text-xs text-muted-foreground">{aiNeeds}</p>}
        </form>
      </div>
      {!!past.data?.length && (
        <section className="mt-12">
          <h2 className="mb-3 text-lg">Past research</h2>
          <DocumentCards documents={past.data} onOpen={(d) => router.push(docHref(d))} />
        </section>
      )}
    </Page>
  );
}

function Running({ research: r }: { research: Research }) {
  const { finishResearch, cancelResearch } = useJobs();
  const [moment, setMoment] = useState<Moment | null>(null);
  const read = r.videos.filter((v) => v.state === 'read');
  const gathering = r.stage === 'searching' || r.stage === 'reading';
  return (
    <Page title={r.deeper ? `Going deeper: ${r.deeper.title}` : r.question} description={r.deeper ? 'You can leave this page. The report gets a new version when it is done.' : 'You can leave this page. The report is kept in Documents when it is done.'}>
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-6">
          <Busy action={<>
            {gathering && read.length > 0 && <Button size="sm" variant="outline" onClick={finishResearch}>Write it now</Button>}
            <Button size="sm" variant="outline" onClick={cancelResearch}>Cancel</Button>
          </>}>{STAGES[r.stage]}</Busy>
          {r.text
            ? <Cited markdown={r.text} sources={[...r.deeper?.sources ?? [], ...toSources(read.map((v) => v.video))]} onOpen={setMoment} />
            : <ol aria-label="Steps so far" className="space-y-2.5 border-l-2 pl-4 leading-relaxed">{r.steps.map((s, i) => <li key={i} className={i < r.steps.length - 1 ? 'text-muted-foreground' : undefined}>{s}</li>)}</ol>}
        </div>
        <aside className="rounded-xl border bg-surface p-4 lg:sticky lg:top-6">
          {r.atMost ? <h2 className="text-base">Up to {r.atMost} videos, in your plan</h2> : <><h2 className="text-base">{usd(r.spent)} of {usd(r.limit)}</h2>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-border"><span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.min(100, (r.spent / r.limit) * 100)}%` }} /></span></>}
          {r.videos.length > 0 && (
            <>
              <h3 className="mt-5 text-sm">{read.length} of {count(r.videos.length, 'video')} useful so far</h3>
              <ul className="mt-1 max-h-[60vh] divide-y overflow-y-auto">
                {r.videos.map(({ video, state, points }) => {
                  const [label, Icon] = STATES[state];
                  return (
                    <li key={video.id} className="flex gap-2 py-2">
                      <Icon className={`mt-0.5 size-3.5 shrink-0 ${state === 'reading' ? 'animate-spin text-primary' : state === 'read' ? 'text-good' : 'text-muted-foreground'}`} aria-hidden />
                      <div className="min-w-0">
                        <button type="button" className="line-clamp-2 text-left font-medium hover:underline" onClick={() => setMoment({ videoId: video.id, title: video.title })}>{video.title}</button>
                        <p className="truncate text-xs text-muted-foreground">{label || count(points, 'note')}, {video.channelName}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </aside>
      </div>
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
    </Page>
  );
}
