'use client';

import Link from '@/components/Link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { DocumentCards } from '@/components/DocumentCard';
import { ExampleButton } from '@/components/ExampleButton';
import { ProjectList } from '@/components/ProjectList';
import { SearchBox } from '@/components/SearchBox';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/misc';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { docHref } from '@/lib/documents';
import { useLoad } from '@/lib/useLoad';
import { useOpenTopic } from '@/lib/useOpenTopic';

export default function Home() {
  const { ai, aiNeeds, tool, settings, save } = useApp();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const { go, adding, error } = useOpenTopic();
  const projects = useLoad(() => backend.projects(), [], true);
  const documents = useLoad(async () => (await backend.contents()).filter((c) => c.typeId !== 'library-answer'), [], true);
  const searches = useLoad(() => backend.searches(), []);

  useEffect(() => {
    const focus = () => input.current?.focus();
    focus();
    window.addEventListener('focus-search', focus);
    return () => window.removeEventListener('focus-search', focus);
  }, []);

  return (
    <div className="mx-auto w-full max-w-4xl px-8 pt-16 pb-12">
      <h1 className="mb-6 text-3xl">What do you want to learn?</h1>
      <SearchBox large label="Topic or YouTube link" placeholder="A topic, or a video, playlist or channel link" action={adding ? 'Opening' : 'Search'} disabled={adding} onSearch={go} inputRef={input}
        other={ai ? { label: 'Deep research', onClick: (text) => router.push(text ? `/research?q=${encodeURIComponent(text)}` : '/research') } : undefined} />
      {ai && (
        <p className="mt-3 text-muted-foreground">
          Search finds videos for you to choose from. Deep research reads up to 30 of them and writes a report{tool ? '' : ', within a budget you set'}.
        </p>
      )}
      {error && <Notice tone="error" className="mt-3">{error}</Notice>}
      {!settings.bookmarkSeen && !!projects.data?.length && (
        <p className="mt-3 flex flex-wrap items-center gap-x-1 text-muted-foreground">
          Already on YouTube? Send a video here with one click.
          <Button size="sm" variant="link" className="h-auto px-1 py-0" onClick={() => void backend.openBookmarkPage().then(() => save({ bookmarkSeen: true })).catch((e) => toast.error(errorMessage(e)))}>Set it up</Button>
          <Button size="sm" variant="ghost" className="h-auto px-1.5 py-0.5 text-muted-foreground" onClick={() => void save({ bookmarkSeen: true }).catch((e) => toast.error(errorMessage(e)))}>No thanks</Button>
        </p>
      )}
      {!ai && (
        <Notice className="mt-3" action={<Button asChild size="sm" variant="outline"><Link href="/settings">Set up AI</Link></Button>}>
          {tool ? aiNeeds : 'Without an OpenRouter key, or a tool like Claude Code, you can search and read transcripts, but not use AI.'}
        </Notice>
      )}
      {!!searches.data?.length && (
        <section className="mt-6" aria-label="Recent searches">
          <ul className="flex flex-wrap items-center gap-1.5">
            {searches.data.slice(0, 6).map((q) => <li key={q}><Button size="sm" variant="secondary" className="max-w-64" onClick={() => go(q)}><span className="truncate">{q}</span></Button></li>)}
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
        <section className="mt-12">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-lg">Pick up where you left off</h2>
            {projects.data.length > 3 && <Link href="/projects" className="text-primary hover:underline">All projects</Link>}
          </div>
          <ProjectList projects={projects.data.slice(0, 3)} onChange={() => Promise.all([projects.reload(), documents.reload()]).then(() => {})} />
        </section>
      )}
      {!!documents.data?.length && (
        <section className="mt-12">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-lg">Latest documents</h2>
            {documents.data.length > 3 && <Link href="/documents" className="text-primary hover:underline">All documents</Link>}
          </div>
          <DocumentCards documents={documents.data.slice(0, 3)} onOpen={(d) => router.push(docHref(d))} />
        </section>
      )}
    </div>
  );
}
