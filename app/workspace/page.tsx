'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Empty, Notice } from '@/components/ui/misc';
import { Chat } from '@/components/workspace/Chat';
import { Sources } from '@/components/workspace/Sources';
import { Write } from '@/components/workspace/Write';
import { errorMessage } from '@/lib/backend';
import { cn } from '@/lib/utils';
import { useWorkspace } from '@/lib/workspace';

const TABS = [['sources', 'Sources'], ['chat', 'Chat'], ['write', 'Write']] as const;

function Workspace() {
  const params = useSearchParams();
  const router = useRouter();
  const ws = useWorkspace();
  const wanted = params.get('project');
  const tab = params.get('tab') ?? 'sources';
  const { open, projectId } = ws;

  useEffect(() => {
    if (wanted) void open(wanted);
  }, [wanted, open]);
  // Once saved, the address names the project, so a reload brings it back.
  useEffect(() => {
    if (!wanted && projectId) router.replace(`/workspace?project=${projectId}&tab=${tab}`);
  }, [wanted, projectId, tab, router]);

  if (ws.error) return <div className="p-8"><Notice tone="error" action={<Button asChild size="sm" variant="outline"><Link href="/projects">All projects</Link></Button>}>{ws.error}</Notice></div>;
  if (ws.loading || (wanted && projectId !== wanted && !ws.topic)) return null;
  if (!ws.topic) {
    return <div className="p-8"><Empty icon={FolderOpen} title="Nothing open" action={<Button asChild><Link href="/">Search a topic</Link></Button>}>Start a search or open one of your projects.</Empty></div>;
  }
  const go = (t: string) => router.replace(`/workspace?${projectId ? `project=${projectId}&` : ''}tab=${t}`);
  const locked = !ws.selected.length;
  return (
    <div className="mx-auto w-full max-w-6xl px-8">
      <header className="no-print pt-6 pb-6">
        <ProjectName key={projectId ?? ws.topic} />
        <div role="tablist" aria-label="Project" className="mt-3 flex gap-6 border-b">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              disabled={id !== 'sources' && locked}
              title={id !== 'sources' && locked ? 'Select a video first' : undefined}
              onClick={() => go(id)}
              className={cn('-mb-px border-b-2 border-transparent pb-2.5 font-medium text-muted-foreground hover:text-foreground disabled:opacity-50', tab === id && 'border-primary text-foreground')}
            >
              {label}
              {id === 'sources' && ws.selected.length > 0 && <span className="ml-1.5 font-normal text-muted-foreground">{ws.selected.length}</span>}
            </button>
          ))}
        </div>
      </header>
      <div role="tabpanel" className={tab === 'chat' && !locked ? undefined : 'pb-10'}>
        {tab === 'chat' && !locked ? <Chat key={projectId} /> : tab === 'write' && !locked ? <Write key={projectId} /> : <Sources onNext={() => go('chat')} />}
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
