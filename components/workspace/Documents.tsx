'use client';

import { useState } from 'react';
import type { Content } from '@/types';
import { typeName } from '@/lib/ai/contentTypes';
import { toSources } from '@/lib/citations';
import { useWorkspace } from '@/lib/workspace';
import { Cited } from '../Cited';
import { DocumentCard, DocumentCards } from '../DocumentCard';
import { VideoDialog, type Moment } from '../VideoDialog';
import { Button } from '../ui/button';
import { Busy } from '../ui/misc';

/** What came out of the project: the latest at reading size, the others beside each other. */
export function Documents({ documents: [latest, ...others], onOpen }: { documents: Content[]; onOpen: (d: Content) => void }) {
  return (
    <div className="space-y-8">
      <DocumentCard doc={latest} wide onOpen={() => onOpen(latest)} />
      {others.length > 0 && (
        <section>
          <h2 className="mb-3 text-base">Earlier</h2>
          <DocumentCards documents={others.map((d) => ({ ...d, projectName: null }))} onOpen={onOpen} />
        </section>
      )}
    </div>
  );
}

export function Draft() {
  const ws = useWorkspace();
  const [moment, setMoment] = useState<Moment | null>(null);
  if (!ws.draft) return null;
  return (
    <div className="mx-auto max-w-[72ch] space-y-6">
      <div className="sticky top-4 z-10"><Busy action={<Button size="sm" variant="outline" onClick={ws.stopWriting}>Stop and keep</Button>}>Writing your {typeName(ws.draft.type.id).toLowerCase()}. You can leave this page.</Busy></div>
      <Cited markdown={ws.draft.text} sources={toSources(ws.selected)} onOpen={setMoment} />
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
    </div>
  );
}
