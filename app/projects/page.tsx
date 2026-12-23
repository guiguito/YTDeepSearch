'use client';

import Link from '@/components/Link';
import { useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { ProjectList } from '@/components/ProjectList';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Empty, Notice, Page } from '@/components/ui/misc';
import { backend } from '@/lib/backend';
import { useLoad } from '@/lib/useLoad';

export default function Projects() {
  const { data, error, reload } = useLoad(() => backend.projects(), [], true);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = data?.filter((p) => `${p.name} ${p.topic} ${p.videos.map((v) => v.title).join(' ')}`.toLowerCase().includes(q));
  return (
    <Page
      title="Projects"
      description="A topic, the videos you chose for it, and your chat about them."
      actions={<>
        {!!data?.length && <Input className="w-56" aria-label="Filter projects" placeholder="Filter by name or video" value={query} onChange={(e) => setQuery(e.target.value)} />}
        <Button asChild><Link href="/">New search</Link></Button>
      </>}
    >
      {error && <Notice tone="error">{error}</Notice>}
      {data?.length === 0 && (
        <Empty icon={FolderOpen} title="No projects yet" action={<Button asChild><Link href="/">Search a topic</Link></Button>}>
          A project is created as soon as you have a video selected.
        </Empty>
      )}
      {!!shown?.length && <ProjectList projects={shown} onChange={reload} />}
      {!!data?.length && !shown?.length && <p className="py-10 text-center text-muted-foreground">No project matches “{query}”.</p>}
    </Page>
  );
}
