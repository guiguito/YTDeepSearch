'use client';

import Link from '@/components/Link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { FolderOpen, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { DocumentView } from '@/components/DocumentView';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Empty, Notice } from '@/components/ui/misc';
import { Chat } from '@/components/workspace/Chat';
import { Documents, Draft } from '@/components/workspace/Documents';
import { Overview } from '@/components/workspace/Overview';
import { Sources } from '@/components/workspace/Sources';
import { Write } from '@/components/workspace/Write';
import { backend, errorMessage } from '@/lib/backend';
import { docHref } from '@/lib/documents';
import { useLoad } from '@/lib/useLoad';
import { cn } from '@/lib/utils';
import { useWorkspace } from '@/lib/workspace';

const TABS = [['sources', 'Sources'], ['chat', 'Chat'], ['documents', 'Documents'], ['overview', 'Overview']] as const;

function Workspace() {
  const params = useSearchParams();
  const router = useRouter();
  const ws = useWorkspace();
  const wanted = params.get('project');
  const doc = params.get('doc');
  const { open, projectId, draft } = ws;
  const opened = !wanted || (projectId === wanted && !ws.loading);
  const docs = useLoad(async () => ({ of: projectId, list: projectId ? await backend.contents(projectId) : [] }), [projectId, doc, !draft], true);
  const documents = docs.data?.of === projectId ? docs.data.list : null;
  // A project opens on what came out of it, once that is known.
  const tab = params.get('tab') ?? (!wanted ? 'sources' : !opened || !(documents || docs.error) ? null : documents?.length ? 'documents' : ws.messages.length ? 'chat' : 'sources');

  useEffect(() => {
    if (wanted) void open(wanted);
  }, [wanted, open]);
  // Once saved, the address names the project, so a reload brings it back. It also keeps the tab chosen above.
  const settled = wanted && params.get('tab');
  useEffect(() => {
    if (!settled && projectId && tab && opened) router.replace(`/workspace?project=${projectId}&tab=${tab}`);
  }, [settled, projectId, tab, opened, router]);

  if (ws.error) return <div className="p-8"><Notice tone="error" action={<Button asChild size="sm" variant="outline"><Link href="/projects">All projects</Link></Button>}>{ws.error}</Notice></div>;
  if (ws.loading || !tab || (wanted && projectId !== wanted && !ws.topic)) return null;
  if (!ws.topic) {
    return <div className="p-8"><Empty icon={FolderOpen} title="Nothing open" action={<Button asChild><Link href="/">Search a topic</Link></Button>}>Start a search or open one of your projects.</Empty></div>;
  }
  const go = (t: string, more = '') => router.replace(`/workspace?${projectId ? `project=${projectId}&` : ''}tab=${t}${more}`);
  const locked = !ws.selected.length;
  if (doc) return <DocumentView key={`${doc}${params.get('changes')}`} id={doc} backLabel={ws.name || 'Documents'} onBack={() => go('documents')} />;

  const written = documents?.length ?? 0;
  const choosing = tab === 'documents' && !draft && !locked && (!written || params.has('new'));
  // Kept videos may all be gone while what was written from them is still here.
  const shut = (id: string) => locked && (id === 'chat' || id === 'overview' || (id === 'documents' && !written));
  const shown = shut(tab) ? 'sources' : tab;
  const totals: Record<string, number> = { sources: ws.selected.length, documents: written };
  const busy: Record<string, boolean> = { chat: ws.answer !== null, documents: !!draft };
  return (
    <div className="mx-auto w-full max-w-6xl px-8">
      <header className="no-print pt-6 pb-6">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1"><ProjectName key={projectId ?? ws.topic} /></div>
          {shown !== 'sources' && !draft && (choosing
            ? written > 0 && <Button variant="ghost" onClick={() => go('documents')}>Cancel</Button>
            : <Button disabled={locked} title={locked ? 'Select a video first' : undefined} onClick={() => go('documents', '&new=1')}><Plus />New document</Button>)}
        </div>
        <div role="tablist" aria-label="Project" className="mt-3 flex gap-6 border-b">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={shown === id}
              disabled={shut(id)}
              title={shut(id) ? 'Select a video first' : undefined}
              onClick={() => go(id)}
              className={cn('-mb-px flex items-center gap-1.5 border-b-2 border-transparent pb-2.5 font-medium text-muted-foreground hover:text-foreground disabled:opacity-50', shown === id && 'border-primary text-foreground')}
            >
              {label}
              {totals[id] > 0 && <span className="font-normal text-muted-foreground">{totals[id]}</span>}
              {busy[id] && <Loader2 className="size-3.5 animate-spin text-primary" aria-label="Working" />}
            </button>
          ))}
        </div>
      </header>
      <div role="tabpanel" className={shown === 'chat' ? undefined : 'pb-10'}>
        {shown === 'chat' ? <Chat key={projectId} onSaved={docs.reload} />
          : shown === 'sources' ? <Sources onAsk={() => go('chat')} onWrite={() => go('documents', '&new=1')} />
          : shown === 'overview' ? documents && <Overview documents={documents} />
          : draft ? <Draft />
          : choosing ? <Write key={projectId} />
          : documents && <Documents documents={documents} onOpen={(d) => router.push(docHref(d))} />}
      </div>
    </div>
  );
}

function ProjectName() {
  const ws = useWorkspace();
  const [name, setName] = useState(ws.name || ws.topic);
  const commit = () => {
    const next = name.trim();
    if (!next) return setName(ws.name);
    if (next !== ws.name) ws.rename(next).catch((e) => toast.error(errorMessage(e)));
  };
  return (
    <Input
      aria-label="Project name"
      value={name}
      maxLength={200}
      onChange={(e) => setName(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="-ml-3 h-auto border-transparent bg-transparent py-1 text-2xl font-semibold tracking-tight shadow-none hover:border-input md:text-2xl dark:bg-transparent"
    />
  );
}

export default function Page() {
  return <Suspense><Workspace /></Suspense>;
}
