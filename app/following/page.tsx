'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Loader2, RefreshCw, Rss, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Follow, Video } from '@/types';
import { Cited } from '@/components/Cited';
import { DocumentCard } from '@/components/DocumentCard';
import { DocumentList } from '@/components/DocumentList';
import { VideoDialog, type Moment } from '@/components/VideoDialog';
import { VideoRow } from '@/components/VideoRow';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Busy, Check, Empty, Notice, Page } from '@/components/ui/misc';
import { BRIEF_VIDEOS } from '@/lib/ai/brief';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { docHref } from '@/lib/documents';
import { ago, count } from '@/lib/format';
import { newVideos, useJobs } from '@/lib/jobs';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export default function Following() {
  const router = useRouter();
  const ws = useWorkspace();
  const { key, settings, save } = useApp();
  const { follows, followsError, checking, checkFollows, reloadFollows, writing, failed, brief, stop } = useJobs();
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Follow | null>(null);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [only, setOnly] = useState<string | null>(null);
  const briefs = useLoad(async () => (await backend.contents()).filter((c) => c.typeId === 'brief'), [writing.brief === undefined]);

  const [latest, ...earlier] = briefs.data ?? [];
  const fresh = newVideos(follows ?? []);
  const one = follows?.find((f) => f.id === only);
  const shown: Video[] = one ? one.videos : fresh;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || adding) return;
    setAdding(true);
    setError(null);
    try {
      await backend.addFollow(text.trim());
      setText('');
      await reloadFollows();
    } catch (e) {
      setError(errorMessage(e));
    }
    setAdding(false);
  };
  const seen = async (videos: Video[]) => {
    try {
      await backend.followSeen(videos.map((v) => v.id));
      await reloadFollows();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const study = (v: Video) => {
    ws.close();
    ws.add(v);
    void seen([v]);
    router.push('/workspace');
  };
  const form = (
    <form onSubmit={(e) => void add(e)} className="flex w-full gap-2">
      <Input aria-label="Channel or topic to follow" placeholder="Channel link or topic" maxLength={200} value={text} disabled={adding} onChange={(e) => setText(e.target.value)} />
      <Button type="submit" disabled={adding || !text.trim()}>{adding && <Loader2 className="animate-spin" />}{adding ? 'Looking' : 'Follow'}</Button>
    </form>
  );
  return (
    <Page
      title="Following"
      description="New videos from channels and topics, checked every few hours while the app is open."
      actions={!!follows?.length && <Button variant="outline" disabled={checking} onClick={() => void checkFollows()}><RefreshCw className={checking ? 'animate-spin' : undefined} />{checking ? 'Checking YouTube' : 'Check now'}</Button>}
    >
      {followsError && <Notice tone="error" className="mb-6">{followsError}</Notice>}
      {follows?.length === 0 && (
        <Empty icon={Rss} title="Follow a channel or a topic" action={<div className="w-[26rem] max-w-full space-y-2">{form}{error && <Notice tone="error" className="text-left">{error}</Notice>}</div>}>
          New videos show up here. AI can then tell you what is new in them, what contradicts what you already have, and which minutes to watch.
        </Empty>
      )}
      {!!follows?.length && (
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="min-w-0">
            {writing.brief ? (
              <section aria-label="Brief" aria-live="polite" className="mb-10 space-y-5">
                <Busy action={<Button size="sm" variant="outline" onClick={() => stop('brief')}>Stop</Button>}>{writing.brief.text ? 'Writing your brief' : `Reading ${writing.brief.label}`}</Busy>
                <Cited markdown={writing.brief.text} sources={writing.brief.sources} onOpen={setMoment} />
              </section>
            ) : failed.brief && <Notice tone="error" className="mb-6">{failed.brief}</Notice>}
            {!writing.brief && !one && latest && (
              <section className="mb-10">
                <h2 className="mb-3 text-lg">Latest brief</h2>
                <DocumentCard doc={latest} wide onOpen={() => router.push(docHref(latest))} />
              </section>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto text-lg">{one ? one.name : fresh.length ? count(fresh.length, 'new video') : 'Nothing new'}</h2>
              {one ? <Button size="sm" variant="ghost" onClick={() => setOnly(null)}>Show what is new</Button> : fresh.length > 0 && (
                <>
                  <Button size="sm" variant="ghost" onClick={() => void seen(fresh)}>Mark all as seen</Button>
                  <Button size="sm" disabled={!key.present || !!writing.brief} title={key.present ? undefined : 'Needs an OpenRouter key, in Settings'} onClick={() => void brief(fresh)}>{fresh.length > BRIEF_VIDEOS ? `Brief me on the latest ${BRIEF_VIDEOS}` : 'Brief me'}</Button>
                </>
              )}
            </div>
            {!one && !fresh.length && <p className="mt-1 text-muted-foreground">You have seen everything found so far. Pick a channel or topic on the right to look at its latest videos.</p>}
            <ul className="mt-2 divide-y">
              {shown.map((v) => (
                <VideoRow key={v.id} video={v} onPlay={() => { setMoment({ videoId: v.id, title: v.title }); void seen([v]); }} action={<Button size="sm" variant="outline" aria-label={`Study ${v.title}`} onClick={() => study(v)}>Study</Button>}>
                  {v.description && <p className="mt-1 line-clamp-2 text-muted-foreground">{v.description}</p>}
                </VideoRow>
              ))}
            </ul>
          </div>
          <div className="space-y-8 lg:sticky lg:top-6">
            <section className="rounded-xl border bg-surface p-4">
              <h2 className="mb-3 text-base">You follow</h2>
              {form}
              {error && <Notice tone="error" className="mt-2">{error}</Notice>}
              <ul className="mt-3 divide-y">
                {follows.map((f) => {
                  const n = f.videos.filter((v) => v.isNew).length;
                  return (
                    <li key={f.id} className="flex items-center gap-2 py-2">
                      <button type="button" aria-pressed={only === f.id} onClick={() => setOnly(only === f.id ? null : f.id)} className="min-w-0 flex-1 text-left hover:text-primary">
                        <span className="block truncate font-medium">{f.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{n > 0 ? `${n} new, checked` : 'Checked'} {f.checkedAt ? ago(f.checkedAt) : 'never'}</span>
                      </button>
                      <Button size="icon" variant="ghost" className="size-7" aria-label={`Stop following ${f.name}`} onClick={() => setRemoving(f)}><X /></Button>
                      {f.error && <span className="sr-only">Last check failed: {f.error}</span>}
                    </li>
                  );
                })}
              </ul>
              {follows.some((f) => f.error) && <p className="mt-2 text-xs text-warning">{follows.filter((f) => f.error).map((f) => f.name).join(', ')} could not be checked. {follows.find((f) => f.error)!.error}</p>}
              <div className="mt-3 border-t pt-3">
                <Check checked={!!settings.autoBrief} onChange={(on) => void save({ autoBrief: on }).catch((e) => toast.error(errorMessage(e)))} label="Write briefs automatically" hint="Whenever a check finds something new. Uses your OpenRouter credit without asking each time." />
              </div>
            </section>
            {earlier.length > 0 && (
              <section>
                <h2 className="mb-2 text-base">Earlier briefs</h2>
                <DocumentList documents={earlier.slice(0, 8)} onOpen={(d) => router.push(docHref(d))} />
              </section>
            )}
          </div>
        </div>
      )}
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
      {removing && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setRemoving(null)}
          title={`Stop following “${removing.name}”?`}
          description="Its list of videos goes away. Briefs and projects stay."
          confirmLabel="Stop following"
          onConfirm={async () => {
            try {
              await backend.removeFollow(removing.id);
              setOnly(null);
              await reloadFollows();
            } catch (e) {
              toast.error(errorMessage(e));
            }
          }}
        />
      )}
    </Page>
  );
}
