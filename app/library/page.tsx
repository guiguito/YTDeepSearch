'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { FileText } from 'lucide-react';
import { DocumentList } from '@/components/DocumentList';
import { DocumentView } from '@/components/DocumentView';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Empty, Notice, Page, Select } from '@/components/ui/misc';
import { CONTENT_TYPES } from '@/lib/ai/contentTypes';
import { backend } from '@/lib/backend';
import { useLoad } from '@/lib/useLoad';

function Library() {
  const router = useRouter();
  const open = useSearchParams().get('doc');
  const { data, error } = useLoad(() => backend.contents(), [open]);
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
      description="Everything you have written, available offline."
      actions={!!data?.length && <>
        <Input className="w-52" aria-label="Search documents" placeholder="Search titles and text" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {CONTENT_TYPES.filter((t) => data.some((d) => d.typeId === t.id)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        {projects.length > 0 && (
          <Select aria-label="Project" className="max-w-48" value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">All projects</option>
            {projects.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </Select>
        )}
      </>}
    >
      {error && <Notice tone="error">{error}</Notice>}
      {data?.length === 0 && (
        <Empty icon={FileText} title="Nothing written yet" action={<Button asChild><Link href="/projects">Open a project</Link></Button>}>
          Open a project and go to Write to turn its videos into a report, an article or a post.
        </Empty>
      )}
      {!!shown?.length && <DocumentList documents={shown} onOpen={(id) => router.push(`/library?doc=${id}`)} />}
      {!!data?.length && !shown?.length && <p className="py-10 text-center text-muted-foreground">No document matches these filters.</p>}
    </Page>
  );
}

export default function LibraryPage() {
  return <Suspense><Library /></Suspense>;
}
