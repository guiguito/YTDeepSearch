'use client';

import { useEffect, useState } from 'react';
import { CircleCheck, Loader2, TriangleAlert } from 'lucide-react';
import type { Source } from '@/types';
import { savedChecks, type Verdict } from '@/lib/ai/check';
import { useApp } from '@/lib/app';
import { errorMessage } from '@/lib/backend';
import { runningCheck, useCheck } from '@/lib/checks';
import { citedClaims } from '@/lib/citations';
import { clock, count } from '@/lib/format';
import { Cited } from './Cited';
import type { Moment } from './VideoDialog';
import { Button } from './ui/button';

/** Text with citations, and what came of comparing each citation with its transcript. */
export function Checked({ markdown, sources, projectId, onOpen }: { markdown: string; sources: Source[]; projectId?: string | null; onOpen: (m: Moment) => void }) {
  const { key } = useApp();
  const { check } = useCheck();
  const [verdicts, setVerdicts] = useState<(Verdict | null)[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    const work = runningCheck(markdown);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- joins a check that is already running
    setBusy(!!work);
    (work ?? savedChecks(markdown, sources)).then(
      (c) => on && setVerdicts(c.verdicts),
      () => savedChecks(markdown, sources).then((c) => on && setVerdicts(c.verdicts), () => {}),
    ).finally(() => on && setBusy(false));
    return () => { on = false; };
  }, [markdown, sources]);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setVerdicts((await check(markdown, sources, projectId ?? null)).verdicts);
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };
  // Verdicts of an earlier version of the text say nothing about this one.
  const claims = citedClaims(markdown, sources);
  const all = verdicts?.length === claims.length ? verdicts : [];
  const weak = claims.flatMap((c, i) => (all[i] && all[i].verdict !== 'yes' ? [{ ...c, ...all[i], n: sources.findIndex((s) => s.videoId === c.videoId) + 1 }] : []));
  const checked = all.filter(Boolean).length;
  return (
    <>
      <Cited markdown={markdown} sources={sources} onOpen={onOpen} verdicts={all.length ? all : undefined} />
      {claims.length > 0 && verdicts && (
        <div className="no-print mb-3 max-w-[72ch] text-xs text-muted-foreground" aria-live="polite">
          {busy ? (
            <p className="flex items-center gap-1.5"><Loader2 className="size-3.5 animate-spin" aria-hidden />Comparing citations with the transcripts</p>
          ) : (
            <>
              {weak.length > 0 && (
                <details className="rounded-md bg-warning-surface px-3 py-2 text-warning">
                  <summary className="cursor-pointer font-medium"><TriangleAlert className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />{weak.length} of {count(checked, 'citation')} may not hold up</summary>
                  <ul className="mt-2 space-y-2 text-foreground">
                    {weak.map((w, i) => (
                      <li key={i}>
                        <button type="button" className="font-medium text-moment underline underline-offset-2" onClick={() => onOpen({ videoId: w.videoId, title: sources[w.n - 1].title, seconds: w.seconds })}>Source {w.n} at {clock(w.seconds)}</button>
                        {' '}{w.verdict === 'no' ? 'does not say this' : 'says only part of this'}{w.reason ? `: ${w.reason}` : '.'}
                        <span className="block text-muted-foreground">“{w.text}”</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {!weak.length && checked > 0 && <p className="flex items-center gap-1.5"><CircleCheck className="size-3.5 text-good" aria-hidden />{count(checked, 'citation')} checked against the transcripts</p>}
              {checked < claims.length && key.present && (
                <Button size="sm" variant="ghost" className="-ml-2.5 text-muted-foreground" onClick={() => void run()}>{checked ? `Check ${claims.length - checked} more` : 'Check citations'}</Button>
              )}
              {error && <p role="alert" className="text-destructive">{error}</p>}
            </>
          )}
        </div>
      )}
    </>
  );
}
