'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { MessageCircleQuestion, Search } from 'lucide-react';
import type { Hit } from '@/types';
import { Cited } from '@/components/Cited';
import { DocumentList } from '@/components/DocumentList';
import { DocumentView } from '@/components/DocumentView';
import { HitText } from '@/components/HitText';
import { VideoDialog, type Moment } from '@/components/VideoDialog';
import { Thumb } from '@/components/VideoRow';
import { Button } from '@/components/ui/button';
import { Busy, Empty, Notice, Page } from '@/components/ui/misc';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { clock, count } from '@/lib/format';
import { useJobs } from '@/lib/jobs';
import { useLoad } from '@/lib/useLoad';

const PER_VIDEO = 3;

function Ask() {
  const router = useRouter();
  const open = useSearchParams().get('doc');
  const { key } = useApp();
  const { writing, failed, askLibrary, stop } = useJobs();
  const [text, setText] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [searched, setSearched] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [moment, setMoment] = useState<Moment | null>(null);
  const size = useLoad(() => backend.librarySize(), []);
  const past = useLoad(async () => (await backend.contents()).filter((c) => c.typeId === 'library-answer'), [open, writing.answer === undefined]);
  const answer = writing.answer;
  const q = text.trim();

  useEffect(() => {
    if (q.length < 2) return;
    let on = true;
    const timer = setTimeout(() => backend.searchLibrary(q).then(
      (found) => { if (on) { setHits(found); setSearched(q); setError(null); } },
      (e) => on && setError(errorMessage(e)),
    ), 150);
    return () => { on = false; clearTimeout(timer); };
  }, [q]);

  if (open) return <div className="mx-auto w-full max-w-6xl px-8 py-6"><DocumentView key={open} id={open} backLabel="Ask" onBack={() => router.push('/ask')} /></div>;

  const videos = [...new Map(hits.map((h) => [h.videoId, h.video])).values()];
  const showing = q.length > 1 && searched !== '';
  return (
    <Page title="Ask your library" description={size.data ? `Searches the ${count(size.data, 'transcript')} saved on this computer, across all projects.` : 'Searches every transcript saved on this computer.'}>
      {size.data === 0 ? (
        <Empty icon={MessageCircleQuestion} title="Nothing to search yet" action={<Button onClick={() => router.push('/')}>Search a topic</Button>}>
          Every video you add to a project becomes searchable here, word for word.
        </Empty>
      ) : (
        <>
          <form role="search" className="flex max-w-3xl gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); if (!q || answer || !key.present) return; setText(''); void askLibrary(q); }}>
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                type="text" autoFocus aria-label="Question or words" placeholder="Ask a question, or look for exact words" maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
                className="h-12 w-full rounded-md border border-input bg-background pr-4 pl-11 text-base focus-visible:outline-offset-0"
              />
            </div>
            <Button type="submit" className="h-12 px-6 text-base" disabled={!q || !!answer || !key.present}>Answer with AI</Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">{key.present ? 'Exact matches show as you type, free and offline. AI also finds passages that use other words.' : 'Exact matches show as you type. AI answers need an OpenRouter key, in Settings.'}</p>

          {failed.answer && !answer && <Notice tone="error" className="mt-5 max-w-3xl">{failed.answer}</Notice>}
          {answer ? (
            <section aria-label="Answer" aria-live="polite" className="mt-8 max-w-3xl space-y-5">
              <h2 className="text-lg">{answer.label}</h2>
              <Busy action={<Button size="sm" variant="outline" onClick={() => stop('answer')}>Stop</Button>}>{answer.text ? 'Writing the answer' : 'Looking through your transcripts'}</Busy>
              <Cited markdown={answer.text} sources={answer.sources} onOpen={setMoment} />
            </section>
          ) : showing ? (
            <section aria-label="Exact matches" className="mt-8 max-w-4xl">
              {error && <Notice tone="error">{error}</Notice>}
              <div role="status"><h2 className="text-base">{hits.length ? `${count(hits.length, 'passage')}${hits.length === 60 ? ' or more' : ''} in ${count(videos.length, 'video')}` : `No transcript contains “${searched}”`}</h2></div>
              {!hits.length && key.present && <p className="mt-1 text-muted-foreground">AI may still find passages that say it in other words.</p>}
              <ul className="mt-2 divide-y">
                {videos.map((v) => {
                  const mine = hits.filter((h) => h.videoId === v.id);
                  return (
                    <li key={v.id} className="flex gap-4 py-4">
                      <Thumb video={v} className="w-32" onPlay={() => setMoment({ videoId: v.id, title: v.title })} />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 font-medium">{v.title}</p>
                        <p className="text-xs text-muted-foreground">{v.channelName}</p>
                        <ul className="mt-1.5 -ml-2">
                          {mine.slice(0, PER_VIDEO).map((h) => (
                            <li key={h.start}>
                              <button type="button" onClick={() => setMoment({ videoId: v.id, title: v.title, seconds: Math.floor(h.start) })} className="flex w-full gap-3 rounded-md px-2 py-1 text-left leading-relaxed hover:bg-accent">
                                <span className="w-11 shrink-0 text-right text-moment">{clock(h.start)}</span>
                                <span className="line-clamp-3 min-w-0"><HitText text={h.text} /></span>
                              </button>
                            </li>
                          ))}
                        </ul>
                        {mine.length > PER_VIDEO && <p className="mt-1 text-xs text-muted-foreground">{count(mine.length - PER_VIDEO, 'more passage')} in this video</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : !!past.data?.length && (
            <section className="mt-10 max-w-4xl">
              <h2 className="mb-2 text-base">Past answers</h2>
              <DocumentList documents={past.data} onOpen={(id) => router.push(`/ask?doc=${id}`)} compact />
            </section>
          )}
        </>
      )}
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
    </Page>
  );
}

export default function AskPage() {
  return <Suspense><Ask /></Suspense>;
}
