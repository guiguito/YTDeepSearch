'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { FileText } from 'lucide-react';
import { DocumentList } from '@/components/DocumentList';
import { Highlights } from '@/components/Highlights';
import { DocumentView } from '@/components/DocumentView';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Empty, Notice, Page, Select } from '@/components/ui/misc';
import { typeName } from '@/lib/ai/contentTypes';
import { backend } from '@/lib/backend';
import { cn } from '@/lib/utils';
import { useLoad } from '@/lib/useLoad';

function Library() {
  const router = useRouter();
  const params = useSearchParams();
  const open = params.get('doc');
  const highlights = params.get('tab') === 'highlights';
  // Answers from the library have their own list, on Ask.
  const { data, error } = useLoad(async () => (await backend.contents()).filter((c) => c.typeId !== 'library-answer'), [open]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [project, setProject] = useState('');

  if (open) return <div className="mx-auto w-full max-w-6xl px-8 py-6"><DocumentView key={open} id={open} backLabel="Library" onBack={() => router.push('/library')} /></div>;

  const projects = [...new Map(data?.flatMap((d) => (d.projectId ? [[d.projectId, d.projectName ?? ''] as const] : [])))];
  const q = query.trim().toLowerCase();
  const shown = data?.filter((d) => (!type || d.typeId === type) && (!project || d.projectId === project) && `${d.title} ${d.content}`.toLowerCase().includes(q));
  return (
    <Page
      title="Library"
      description="Everything you have written and highlighted, available offline."
      actions={!highlights && !!data?.length && <>
        <Input className="w-52" aria-label="Search documents" placeholder="Search titles and text" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {[...new Set(data.map((d) => d.typeId))].map((id) => <option key={id} value={id}>{typeName(id)}</option>)}
        </Select>
        {projects.length > 0 && (
          <Select aria-label="Project" className="max-w-48" value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">All projects</option>
            {projects.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </Select>
        )}
      </>}
    >
      <div role="tablist" aria-label="Library" className="mb-6 flex gap-6 border-b">
        {([['Documents', false], ['Highlights', true]] as const).map(([label, tab]) => (
          <button key={label} type="button" role="tab" aria-selected={tab === highlights} onClick={() => router.replace(tab ? '/library?tab=highlights' : '/library')} className={cn('-mb-px border-b-2 border-transparent pb-2.5 font-medium text-muted-foreground hover:text-foreground', tab === highlights && 'border-primary text-foreground')}>{label}</button>
        ))}
      </div>
      <div role="tabpanel">
        {highlights ? <Highlights /> : <>
          {error && <Notice tone="error">{error}</Notice>}
          {data?.length === 0 && (
            <Empty icon={FileText} title="Nothing written yet" action={<Button asChild><Link href="/projects">Open a project</Link></Button>}>
              Open a project and go to Write to turn its videos into a report, an article or a post.
            </Empty>
          )}
          {!!shown?.length && <DocumentList documents={shown} onOpen={(id) => router.push(`/library?doc=${id}`)} />}
          {!!data?.length && !shown?.length && <p className="py-10 text-center text-muted-foreground">No document matches these filters.</p>}
        </>}
      </div>
    </Page>
  );
}

export default function LibraryPage() {
  return <Suspense><Library /></Suspense>;
}
