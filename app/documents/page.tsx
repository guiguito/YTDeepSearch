'use client';

import Link from '@/components/Link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { FileText } from 'lucide-react';
import { DocumentCards } from '@/components/DocumentCard';
import { DocumentView } from '@/components/DocumentView';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Empty, Notice, Page, Select } from '@/components/ui/misc';
import { typeName } from '@/lib/ai/contentTypes';
import { backend } from '@/lib/backend';
import { useLoad } from '@/lib/useLoad';

function Documents() {
  const router = useRouter();
  const params = useSearchParams();
  const open = params.get('doc');
  // Answers from the library have their own list, on Ask.
  const { data, error } = useLoad(async () => (await backend.contents()).filter((c) => c.typeId !== 'library-answer'), [open], true);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [project, setProject] = useState('');

  if (open) return <DocumentView key={`${open}${params.get('changes')}`} id={open} backLabel="Documents" onBack={() => router.push('/documents')} />;

  const projects = [...new Map(data?.flatMap((d) => (d.projectId ? [[d.projectId, d.projectName ?? ''] as const] : [])))];
  const q = query.trim().toLowerCase();
  const shown = data?.filter((d) => (!type || d.typeId === type) && (!project || d.projectId === project) && `${d.title} ${d.content}`.toLowerCase().includes(q));
  return (
    <Page
      title="Documents"
      description="Everything written from your videos, available offline."
      actions={!!data?.length && <>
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
      {error && <Notice tone="error">{error}</Notice>}
      {data?.length === 0 && (
        <Empty icon={FileText} title="Nothing written yet" action={<Button asChild><Link href="/projects">Open a project</Link></Button>}>
          Open a project and choose New document to turn its videos into a report, an article or a post.
        </Empty>
      )}
      {!!shown?.length && <DocumentCards documents={shown} onOpen={(d) => router.push(`/documents?doc=${d.id}`)} />}
      {!!data?.length && !shown?.length && <p className="py-10 text-center text-muted-foreground">No document matches these filters.</p>}
    </Page>
  );
}

export default function DocumentsPage() {
  return <Suspense><Documents /></Suspense>;
}
