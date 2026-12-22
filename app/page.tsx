'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ExampleButton } from '@/components/ExampleButton';
import { ProjectList } from '@/components/ProjectList';
import { isListLink, isVideoLink, SearchBox } from '@/components/SearchBox';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/misc';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export default function Home() {
  const router = useRouter();
  const ws = useWorkspace();
  const { key } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const projects = useLoad(() => backend.projects(), []);
  const searches = useLoad(() => backend.searches(), []);

  useEffect(() => {
    const focus = () => input.current?.focus();
    focus();
    window.addEventListener('focus-search', focus);
    return () => window.removeEventListener('focus-search', focus);
  }, []);

  const go = async (text: string) => {
    setError(null);
    const list = isListLink(text);
    if (!list && !isVideoLink(text)) {
      ws.start(text);
      return router.push('/workspace');
    }
    setAdding(true);
    try {
      if (list) {
        ws.close();
        await ws.addList(text);
      } else {
        const video = await backend.video(text);
        ws.close();
        ws.add(video);
      }
      router.push('/workspace');
    } catch (e) {
      setError(errorMessage(e));
      setAdding(false);
    }
  };
  return (
    <div className="mx-auto w-full max-w-4xl px-8 pt-20 pb-12">
      <h1 className="mb-6 text-3xl">What do you want to learn?</h1>
      <SearchBox large label="Topic or YouTube link" placeholder="A topic, or a video, playlist or channel link" action={adding ? 'Opening' : 'Search'} disabled={adding} onSearch={(t) => void go(t)} inputRef={input} />
      {key.present && (
        <p className="mt-3 text-muted-foreground">
          Got a hard question? <Link href="/research" className="font-medium text-primary hover:underline">Start a deep research</Link>: AI reads up to 30 videos and writes a report, within a budget you set.
        </p>
      )}
      {error && <Notice tone="error" className="mt-3">{error}</Notice>}
      {!key.present && (
        <Notice className="mt-3" action={<Button asChild size="sm" variant="outline"><Link href="/settings">Add key</Link></Button>}>
          Without an OpenRouter key you can search and read transcripts, but not use AI.
        </Notice>
      )}
      {!!searches.data?.length && (
        <section className="mt-6" aria-label="Recent searches">
          <ul className="flex flex-wrap items-center gap-1.5">
            {searches.data.slice(0, 6).map((q) => <li key={q}><Button size="sm" variant="secondary" className="max-w-64" onClick={() => void go(q)}><span className="truncate">{q}</span></Button></li>)}
            <li><Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => void backend.clearSearches().then(searches.reload)}>Clear history</Button></li>
          </ul>
        </section>
      )}
      {projects.error && <Notice tone="error" className="mt-10">{projects.error}</Notice>}
      {projects.data?.length === 0 && (
        <section className="mt-14 flex items-center gap-4 rounded-xl border bg-surface p-4">
          <p className="min-w-0 flex-1"><span className="block font-medium">New here?</span><span className="text-muted-foreground">Look around a finished project: answers that open the video at the right second, key moments and a report.</span></p>
          <ExampleButton />
        </section>
      )}
      {!!projects.data?.length && (
        <section className="mt-14">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-lg">Pick up where you left off</h2>
            {projects.data.length > 5 && <Link href="/projects" className="text-primary hover:underline">All projects</Link>}
          </div>
          <ProjectList projects={projects.data.slice(0, 5)} onChange={projects.reload} />
        </section>
      )}
    </div>
  );
}
