'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { Transcript } from '@/types';
import { backend, errorMessage } from '@/lib/backend';
import { videoUrl } from '@/lib/citations';
import { clock } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Busy, Notice } from './ui/misc';

const language = (code: string) => {
  try {
    return new Intl.DisplayNames('en', { type: 'language' }).of(code) ?? code;
  } catch {
    return code; // YouTube has a few codes of its own.
  }
};

export interface Moment { videoId: string; title: string; seconds?: number }

/** The saved captions of one video, opened at the cited moment. Works offline. */
export function TranscriptDialog({ moment, onClose }: { moment: Moment | null; onClose: () => void }) {
  return (
    <Dialog open={!!moment} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[80vh] flex-col sm:max-w-2xl">
        {moment && <Body key={`${moment.videoId}:${moment.seconds}`} {...moment} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({ videoId, title, seconds }: Moment) {
  const [data, setData] = useState<Transcript | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const here = useRef<HTMLLIElement>(null);

  useEffect(() => {
    let on = true;
    backend.transcript(videoId).then((t) => on && setData(t), (e) => on && setError(errorMessage(e)));
    return () => { on = false; };
  }, [videoId]);

  // The last line that starts at or before the cited second.
  const current = useMemo(() => {
    if (!data || seconds === undefined) return -1;
    return data.segments.findLastIndex((s) => Math.floor(s.start) <= seconds);
  }, [data, seconds]);
  useEffect(() => {
    if (!query) here.current?.scrollIntoView({ block: 'center' });
  }, [current, query]);

  const words = query.trim().toLowerCase();
  const lines = data?.segments.map((s, i) => ({ ...s, i })).filter((s) => !words || s.text.toLowerCase().includes(words)) ?? [];
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-6 leading-snug">{title}</DialogTitle>
        <DialogDescription>
          {data ? `Captions in ${language(data.language)}, ${data.auto ? 'made by YouTube' : 'uploaded by the creator'}. Click a line to watch from there.` : 'Transcript'}
        </DialogDescription>
      </DialogHeader>
      <div className="flex gap-2">
        <Input placeholder="Search in this transcript" aria-label="Search in this transcript" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button variant="outline" onClick={() => void backend.openUrl(videoUrl(videoId, seconds))}>
          <ExternalLink />Watch{seconds === undefined ? '' : ` at ${clock(seconds)}`}
        </Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Busy>Reading captions</Busy>}
      {data && (
        <ol className="-mx-2 min-h-0 flex-1 overflow-y-auto">
          {lines.map((s) => (
            <li key={s.i} ref={s.i === current ? here : undefined}>
              <button
                type="button"
                aria-current={s.i === current || undefined}
                onClick={() => void backend.openUrl(videoUrl(videoId, Math.floor(s.start)))}
                className={cn('flex w-full gap-3 rounded-md px-2 py-1 text-left leading-relaxed hover:bg-accent', s.i === current && 'bg-moment-surface')}
              >
                <span className="w-14 shrink-0 text-right text-moment">{clock(s.start)}</span>
                <span>{s.text}</span>
              </button>
            </li>
          ))}
          {words && !lines.length && <li className="px-2 py-6 text-center text-muted-foreground">No line contains “{query}”.</li>}
        </ol>
      )}
    </>
  );
}
