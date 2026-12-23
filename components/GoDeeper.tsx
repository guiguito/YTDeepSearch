'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useApp } from '@/lib/app';
import { useJobs } from '@/lib/jobs';
import type { Content } from '@/types';
import { ResearchLimit, useLimit } from './ResearchLimit';
import { Button } from './ui/button';
import { Field } from './ui/misc';
import { Textarea } from './ui/textarea';

/** Takes a finished report further: into its own gaps, or into what the user asks. */
export function GoDeeper({ doc, disabled }: { doc: Content; disabled: boolean }) {
  const router = useRouter();
  const { ai, aiNeeds } = useApp();
  const { research, startResearch } = useJobs();
  const [wish, setWish] = useState('');
  const limit = useLimit({ usd: 0.1, videos: 10 }, doc.content.length);
  const go = (e: FormEvent) => {
    e.preventDefault();
    void startResearch(doc.topic, limit.limit.usd, limit.atMost, { doc, wish: wish.trim() });
    router.push('/research');
  };
  return (
    <section className="no-print" aria-label="Go deeper">
      <h2 className="text-base">Go deeper</h2>
      <p className="mt-0.5 mb-3 text-muted-foreground">Finds more videos on what this report can’t tell you, and updates it. You see each change, and can undo them.</p>
      {ai ? (
        <form className="space-y-3" onSubmit={go}>
          <Field label="What to look into" htmlFor="wish">
            <Textarea id="wish" rows={2} maxLength={500} placeholder="Leave empty for the gaps it names" value={wish} onChange={(e) => setWish(e.target.value)} disabled={disabled} />
          </Field>
          <ResearchLimit {...limit} />
          <Button type="submit" size="sm" disabled={disabled || !limit.ok || !!research?.running}>{research?.running ? 'Research is running' : 'Go deeper'}</Button>
        </form>
      ) : <p className="text-muted-foreground">{aiNeeds}</p>}
    </section>
  );
}
