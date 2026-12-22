'use client';

import { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { Transcript } from '@/types';
import { backend, errorMessage } from '@/lib/backend';
import { videoUrl } from '@/lib/citations';
import { clock } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Busy, Notice } from './ui/misc';

const language = (code: string) => {
  try {
    return new Intl.DisplayNames('en', { type: 'language' }).of(code) ?? code;
  } catch {
    return code; // YouTube has a few codes of its own.
  }
};

/** YouTube's player error codes, and our own 'offline'. */
const playerError = (code: unknown) =>
  code === 101 || code === 150 ? 'The creator only lets this video play on YouTube.'
  : code === 100 ? 'This video was removed or made private.'
  : code === 'offline' ? 'YouTube could not be reached. Check your connection.'
  : 'This video could not be played here.';

export interface Moment { videoId: string; title: string; seconds?: number }

/** A video beside its transcript, playing from the cited moment. The transcript also works offline. */
export function VideoDialog({ moment, onClose }: { moment: Moment | null; onClose: () => void }) {
  return (
    <Dialog open={!!moment} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        // Not the player: keys pressed there never reach the app, so Escape would not close the dialog.
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
        className="h-[min(34rem,88vh,calc(36vw+7rem))] grid-cols-[minmax(0,1.7fr)_minmax(17rem,1fr)] gap-0 overflow-hidden p-0 outline-none sm:max-w-[min(76rem,calc(100%-3rem))]"
      >
        {moment && <Body key={`${moment.videoId}:${moment.seconds}`} {...moment} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({ videoId, title, seconds }: Moment) {
  const [data, setData] = useState<Transcript | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [player, setPlayer] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [now, setNow] = useState(seconds);
  const frame = useRef<HTMLIFrameElement>(null);
  const here = useRef<HTMLLIElement>(null);
  const reading = useRef(false);

  useEffect(() => {
    let on = true;
    backend.transcript(videoId).then((t) => on && setData(t), (e) => on && setError(errorMessage(e)));
    backend.playerUrl().then((url) => on && (url ? setPlayer(url) : setFailed(playerError(null))), () => on && setFailed(playerError(null)));
    return () => { on = false; };
  }, [videoId]);

  useEffect(() => {
    const hear = ({ source, data: message }: MessageEvent) => {
      if (!frame.current || source !== frame.current.contentWindow) return;
      if (typeof message?.time === 'number') setNow(message.time);
      if (message?.error !== undefined) setFailed(playerError(message.error));
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, []);
  const tell = (message: { seek: number } | { pause: true }) => frame.current?.contentWindow?.postMessage(message, '*');

  const openOnYouTube = (at = now) => {
    tell({ pause: true });
    void backend.openUrl(videoUrl(videoId, at === undefined ? undefined : Math.floor(at)));
  };
  const watchFrom = (start: number) => {
    if (failed) return openOnYouTube(start);
    setNow(start);
    tell({ seek: start });
  };

  // The last line that starts at or before the current second.
  const current = data && now !== undefined ? data.segments.findLastIndex((s) => Math.floor(s.start) <= now) : -1;
  // Follow the video, but never pull the text away from someone pointing at it.
  useEffect(() => {
    if (!query && !reading.current) here.current?.scrollIntoView({ block: 'center' });
  }, [current, query]);

  const words = query.trim().toLowerCase();
  const lines = data?.segments.map((s, i) => ({ ...s, i })).filter((s) => !words || s.text.toLowerCase().includes(words)) ?? [];
  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-col overflow-y-auto">
        <div className="relative aspect-video w-full shrink-0 bg-black">
          {failed ? (
            <div role="alert" className="absolute inset-0 grid place-content-center justify-items-center gap-4 p-6 text-center text-white">
              <p>{failed}</p>
              <Button onClick={() => openOnYouTube()}><ExternalLink />Watch on YouTube</Button>
            </div>
          ) : player && (
            <iframe
              ref={frame}
              title={`Video: ${title}`}
              src={`${player}?v=${encodeURIComponent(videoId)}&t=${seconds ?? 0}`}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              className="absolute inset-0 size-full"
            />
          )}
        </div>
        <div className="flex items-start gap-4 p-5">
          <div className="min-w-0 flex-1">
            <DialogTitle className="line-clamp-3 text-lg leading-snug">{title}</DialogTitle>
            <DialogDescription className="mt-1">
              {data ? `Captions in ${language(data.language)}, ${data.auto ? 'made by YouTube' : 'uploaded by the creator'}` : 'Video and transcript'}
            </DialogDescription>
          </div>
          {!failed && <Button variant="outline" size="sm" onClick={() => openOnYouTube()}><ExternalLink />Open on YouTube</Button>}
        </div>
      </div>
      <section aria-label="Transcript" className="flex min-h-0 min-w-0 flex-col gap-3 border-l bg-surface pt-3.5">
        <h3 className="px-4 text-base">Transcript</h3>
        {data && <div className="px-4"><Input className="bg-background" placeholder="Search in this transcript" aria-label="Search in this transcript" value={query} onChange={(e) => setQuery(e.target.value)} /></div>}
        {error && <div className="px-4"><Notice>{error}</Notice></div>}
        {!data && !error && <div className="px-4"><Busy>Reading captions</Busy></div>}
        {data && (
          <ol
            className="min-h-0 flex-1 overflow-y-auto px-2 pb-3"
            onPointerEnter={() => { reading.current = true; }}
            onPointerLeave={() => { reading.current = false; }}
          >
            {lines.map((s) => (
              <li key={s.i} ref={s.i === current ? here : undefined}>
                <button
                  type="button"
                  aria-current={s.i === current || undefined}
                  onClick={() => watchFrom(s.start)}
                  className={cn('flex w-full gap-3 rounded-md px-2 py-1 text-left leading-relaxed hover:bg-accent', s.i === current && 'bg-moment-surface hover:bg-moment-surface')}
                >
                  <span className="w-11 shrink-0 text-right text-moment">{clock(s.start)}</span>
                  <span className="min-w-0">{s.text}</span>
                </button>
              </li>
            ))}
            {words && !lines.length && <li className="px-2 py-6 text-center text-muted-foreground">No line contains “{query}”.</li>}
          </ol>
        )}
      </section>
    </>
  );
}
