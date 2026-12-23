'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Bookmark, ExternalLink, ScanText, Loader2, RotateCcw, SkipBack, SkipForward, Sparkles, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import type { Highlight, Transcript, Video } from '@/types';
import { nearlySilent, shownIn } from '@/lib/ai/screen';
import { findMoments, neighbour, nextStop, savedMoments, type KeyMoment } from '@/lib/ai/moments';
import { useApp } from '@/lib/app';
import { backend, errorCode, errorMessage } from '@/lib/backend';
import { languageName, misheard } from '@/lib/captions';
import { chapterLines, mostReplayed } from '@/lib/chapters';
import { videoUrl } from '@/lib/citations';
import { clock, compact, day, hoursMinutes, parseDuration } from '@/lib/format';
import { useJobs } from '@/lib/jobs';
import { cn } from '@/lib/utils';
import { TRANSCRIPT } from '@/lib/useLoad';
import { resumeAt, saveWatched, watchedOf } from '@/lib/watched';
import { useWorkspace } from '@/lib/workspace';
import { ScreenButton } from './ScreenButton';
import { SpeechButton } from './SpeechButton';
import { Timeline } from './Timeline';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Busy, Check, Notice } from './ui/misc';

/** YouTube's player error codes, and our own 'offline'. */
const playerError = (code: unknown) =>
  code === 101 || code === 150 ? 'The creator only lets this video play on YouTube.'
  : code === 100 ? 'This video was removed or made private.'
  : code === 'offline' ? 'YouTube could not be reached. Check your connection.'
  : 'This video could not be played here.';

type Panel = 'moments' | 'chapters' | 'transcript';
const PANELS: Record<Panel, string> = { moments: 'Key moments', chapters: 'Chapters', transcript: 'Transcript' };
const SAVE_EVERY = 5000;
/** Looking up a citation is not watching, until it goes on for this long. */
const LOOKING_UP = 30_000;

export interface Moment { videoId: string; title: string; seconds?: number }

/** A video beside its transcript, playing from the cited moment. The transcript also works offline. */
export function VideoDialog({ moment, onClose }: { moment: Moment | null; onClose: () => void }) {
  return (
    <Dialog open={!!moment} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        // Not the player: keys pressed there never reach the app, so Escape would not close the dialog.
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
        className="h-[min(41rem,92vh,calc(36vw+13.5rem))] grid-cols-[minmax(0,1.7fr)_minmax(17rem,1fr)] gap-0 overflow-hidden p-0 outline-none sm:max-w-[min(76rem,calc(100%-3rem))]"
      >
        {moment && <Body key={`${moment.videoId}:${moment.seconds}`} {...moment} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({ videoId, title, seconds }: Moment) {
  const [data, setData] = useState<Transcript | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [query, setQuery] = useState('');
  const [replacing, setReplacing] = useState(false);
  const busy = useJobs().speech[videoId] !== undefined;
  const ws = useWorkspace();
  const [player, setPlayer] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // Without a moment to go to, a video goes on where it was left.
  const [resumed, setResumed] = useState(() => (seconds === undefined ? resumeAt(watchedOf(videoId)) : 0));
  const [start] = useState(seconds ?? resumed);
  const [now, setNow] = useState(seconds ?? (resumed || undefined));
  const [about, setAbout] = useState<Video | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const here = useRef<HTMLLIElement>(null);
  const reading = useRef(false);
  const search = useRef<HTMLInputElement>(null);
  const marking = useRef(false);
  const { ai, refreshCost } = useApp();
  const [moments, setMoments] = useState<KeyMoment[]>([]);
  const [finding, setFinding] = useState(false);
  const [onlyKey, setOnlyKey] = useState(false);
  // Whoever comes for a cited moment wants its words, everyone else an overview. Until chosen by hand.
  const [chosen, setChosen] = useState<Panel | null>(seconds === undefined ? null : 'transcript');
  const chapters = about?.chapters ?? [];
  const replayed = about?.replayed ?? [];
  const panels = (['moments', 'chapters', 'transcript'] as const).filter((p) => p === 'transcript' || (p === 'moments' ? moments : chapters).length > 0);
  const panel = chosen && panels.includes(chosen) ? chosen : panels[0];
  const [marks, setMarks] = useState<Highlight[]>([]);
  // Where the video was last sent. Until it gets there, the times it reports are old news.
  const sent = useRef<{ to: number; at: number } | null>(null);
  const asking = useRef(new AbortController());

  const load = useCallback(async () => {
    try {
      const t = await backend.transcript(videoId);
      setData(t);
      setError(null);
      // Chapters and the rest are extras: without them the window is what it always was.
      if (t.video?.chapters) setAbout(t.video);
      else backend.details(videoId).then(setAbout, () => setAbout(t.video));
    } catch (e) {
      setError({ code: errorCode(e), message: errorMessage(e) });
    }
  }, [videoId]);
  useEffect(() => {
    let on = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the transcript
    void load();
    savedMoments(videoId).then((m) => on && m && setMoments(m), () => {});
    backend.highlights(videoId).then((h) => on && setMarks(h), () => {});
    backend.playerUrl().then((url) => on && (url ? setPlayer(url) : setFailed(playerError(null))), () => on && setFailed(playerError(null)));
    return () => { on = false; };
  }, [videoId, load]);
  // Everything derived from the old words went with them.
  const replaced = () => {
    setReplacing(false);
    setMoments([]);
    setOnlyKey(false);
    setChosen('transcript');
    void load();
    if (ws.selected.some((v) => v.id === videoId)) ws.retryTranscript(videoId);
  };
  // Transcribing goes on when this window is closed, so it may finish after it was opened again.
  const wasBusy = useRef(busy);
  useEffect(() => {
    if (wasBusy.current && !busy) void load();
    wasBusy.current = busy;
  }, [busy, load]);
  useEffect(() => {
    const again = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== videoId) return;
      setChosen('transcript');
      void load();
    };
    window.addEventListener(TRANSCRIPT, again);
    return () => window.removeEventListener(TRANSCRIPT, again);
  }, [videoId, load]);
  const restore = async () => {
    try {
      await backend.freshTranscript(videoId);
      replaced();
    } catch (e) {
      toast.error('The transcript is unchanged', { description: errorMessage(e) });
    }
  };
  useEffect(() => {
    const abort = (asking.current = new AbortController());
    return () => abort.abort();
  }, []);

  const tell = useCallback((message: { seek: number } | { pause: true } | { toggle: true }) => frame.current?.contentWindow?.postMessage(message, '*'), []);
  const seek = useCallback((to: number) => {
    sent.current = { to, at: Date.now() };
    setNow(to);
    tell({ seek: to });
  }, [tell]);
  const end = data?.segments.at(-1);
  const length = parseDuration(about?.duration ?? '') || (end ? end.start + end.duration : 0);
  const place = useRef({ at: 0, length: 0, watching: 0, heard: 0, saved: 0 });
  useEffect(() => { place.current.length = length; }, [length]);
  const save = useCallback(() => {
    const p = place.current;
    if (!p.at || !p.length || (seconds !== undefined && p.watching < LOOKING_UP)) return;
    p.saved = Date.now();
    saveWatched(videoId, p.at, p.length);
  }, [seconds, videoId]);
  /** The player only tells the time while it plays, about twice a second. */
  const played = useCallback((at: number) => {
    const p = place.current;
    const t = Date.now();
    p.watching += Math.min(1000, t - p.heard);
    p.heard = t;
    p.at = at;
    if (t - p.saved > SAVE_EVERY) save();
  }, [save]);
  useEffect(() => save, [save]);
  useEffect(() => {
    const hear = ({ source, data: message }: MessageEvent) => {
      if (!frame.current || source !== frame.current.contentWindow) return;
      if (typeof message?.time === 'number') {
        const time: number = message.time;
        const s = sent.current;
        if (s && Math.abs(time - s.to) > 8 && Date.now() - s.at < 6000) return;
        sent.current = null;
        setNow(time);
        played(time);
        if (onlyKey) {
          const next = nextStop(moments, time);
          if (next === 'end') {
            tell({ pause: true });
            setOnlyKey(false);
          } else if (next !== null) seek(next);
        }
      }
      if (message?.error !== undefined) setFailed(playerError(message.error));
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [moments, onlyKey, played, seek, tell]);

  const openOnYouTube = (at = now) => {
    tell({ pause: true });
    void backend.openUrl(videoUrl(videoId, at === undefined ? undefined : Math.floor(at)));
  };
  const watchFrom = (start: number) => {
    if (failed) return openOnYouTube(start);
    // Going somewhere else by hand means wanting to watch there.
    if (onlyKey && nextStop(moments, start) !== null) setOnlyKey(false);
    seek(start);
  };
  const playOnly = (on: boolean) => {
    setOnlyKey(on);
    const to = on ? nextStop(moments, now ?? 0) : null;
    if (to !== null) seek(to === 'end' ? moments[0].start : to);
  };
  const find = async () => {
    if (!data) return;
    const { signal } = asking.current;
    setFinding(true);
    try {
      const found = await findMoments(data, title, signal);
      if (!signal.aborted) {
        setMoments(found);
        setChosen('moments');
      }
    } catch (e) {
      if (!signal.aborted) toast.error('No key moments', { description: errorMessage(e) });
    }
    setFinding(false);
    void refreshCost();
  };
  const mark = async (s: { start: number; text: string }) => {
    if (marking.current) return;
    marking.current = true;
    const old = marks.find((m) => m.start === s.start);
    try {
      if (!old) {
        const added = await backend.addHighlight(videoId, s.start, s.text);
        setMarks((all) => [added, ...all]);
      } else if (old.note) toast.info('This highlight has a note, so it is kept.', { description: 'Clear the note first, or delete it in Highlights.' });
      else {
        await backend.deleteHighlight(old.id);
        setMarks((all) => all.filter((m) => m.id !== old.id));
      }
    } catch (e) {
      toast.error('The highlight was not changed', { description: errorMessage(e) });
    }
    marking.current = false;
  };
  const note = async (id: string, text: string) => {
    if (marks.find((m) => m.id === id)?.note === text) return;
    try {
      await backend.noteHighlight(id, text);
      setMarks((all) => all.map((m) => (m.id === id ? { ...m, note: text } : m)));
    } catch (e) {
      toast.error('The note was not saved', { description: errorMessage(e) });
    }
  };

  // The last line that starts at or before the current second.
  const current = data && now !== undefined ? data.segments.findLastIndex((s) => Math.floor(s.start) <= now) : -1;
  // Follow the video, but never pull the text away from someone pointing at it.
  useEffect(() => {
    if (!query && !reading.current) here.current?.scrollIntoView({ block: 'center' });
  }, [current, query, panel]);

  const line = data?.segments[current];
  const marked = !!line && marks.some((m) => m.start === line.start);
  const next = failed ? undefined : neighbour(moments, now ?? -1, 1);
  const previous = failed ? undefined : neighbour(moments, now ?? 0, -1);
  const keys: Record<string, (() => void) | undefined> = {
    ' ': failed ? undefined : () => tell({ toggle: true }),
    k: failed ? undefined : () => tell({ toggle: true }),
    arrowleft: failed || now === undefined ? undefined : () => watchFrom(Math.max(0, now - 5)),
    arrowright: failed || now === undefined ? undefined : () => watchFrom(Math.min(length, now + 5)),
    n: next === undefined ? undefined : () => watchFrom(next),
    p: previous === undefined ? undefined : () => watchFrom(previous),
    h: line && (() => void mark(line)),
    '/': data ? () => { setChosen('transcript'); setTimeout(() => search.current?.focus()); } : undefined,
  };
  const pressed = useRef(keys);
  useEffect(() => { pressed.current = keys; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || on.closest('input:not([type=checkbox]), textarea, select')) return;
      // Space presses the button that has the focus.
      if (e.key === ' ' && on.closest('button, input')) return;
      const run = pressed.current[e.key.toLowerCase()];
      if (!run) return;
      e.preventDefault();
      if (!e.repeat || e.key.startsWith('Arrow')) run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const other = data && misheard(data);
  const mute = data?.language === '';
  // Known in the project, even when it has no transcript to say so.
  const video = about ?? ws.selected.find((v) => v.id === videoId) ?? null;
  const peak = mostReplayed(replayed, length);
  const opening = data ? chapterLines(chapters, data.segments) : new Map<number, never[]>();
  const words = query.trim().toLowerCase();
  const lines = data?.segments.map((s, i) => ({ ...s, i })).filter((s) => !words || s.text.toLowerCase().includes(words)) ?? [];
  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-col overflow-y-auto">
        <div
          className="relative aspect-video w-full shrink-0 bg-black"
          // Keys pressed in the player stay in the player. Once the pointer leaves it, they are the app's again.
          onPointerLeave={(e) => {
            if (document.activeElement === frame.current && !document.fullscreenElement) e.currentTarget.closest<HTMLElement>('[role=dialog]')?.focus();
          }}
        >
          {failed ? (
            <div role="alert" className="absolute inset-0 grid place-content-center justify-items-center gap-4 p-6 text-center text-white">
              <p>{failed}</p>
              <Button onClick={() => openOnYouTube()}><ExternalLink />Watch on YouTube</Button>
            </div>
          ) : player && (
            <iframe
              ref={frame}
              title={`Video: ${title}`}
              src={`${player}?v=${encodeURIComponent(videoId)}&t=${start}`}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              className="absolute inset-0 size-full"
            />
          )}
        </div>
        <div className="flex items-start gap-4 px-5 pt-4 pb-3">
          <div className="min-w-0 flex-1">
            <DialogTitle className="line-clamp-3 text-lg leading-snug">{title}</DialogTitle>
            {about && (
              <p className="mt-1 text-muted-foreground">
                <span className="font-medium text-foreground">{about.channelName}</span>
                {about.subscriberCount ? `, ${compact(about.subscriberCount)} subscribers` : ''}.{' '}
                <span className="whitespace-nowrap">
                  {[`${compact(about.viewCount)} views`, about.likeCount && `${compact(about.likeCount)} likes`, about.publishedAt && day(about.publishedAt)].filter(Boolean).join(', ')}
                </span>
              </p>
            )}
            <DialogDescription className="mt-0.5 inline">
              {data && mute ? 'No captions, only what the picture shows' : data ? `Captions in ${languageName(data.language)}, ${data.local ? 'made on this computer' : data.auto ? 'made by YouTube' : 'uploaded by the creator'}` : 'Video and transcript'}
            </DialogDescription>{' '}
            {data && !mute && !busy && !replacing && !other && (
              <button type="button" className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground" onClick={() => { setReplacing(true); setChosen('transcript'); }}>{data.local ? 'Not right?' : 'Wrong captions?'}</button>
            )}
          </div>
          {!failed && <Button variant="outline" size="sm" onClick={() => openOnYouTube()}><ExternalLink />Open on YouTube</Button>}
        </div>
        {length > 0 && (moments.length > 0 || marks.length > 0 || chapters.length > 0 || replayed.length > 0) && (
          <div className="px-5 pb-3"><Timeline length={length} moments={moments} highlights={marks} chapters={chapters} replayed={replayed} now={now} onSeek={watchFrom} /></div>
        )}
        {data && (
          <div className="flex flex-wrap items-center gap-2 px-5 pb-5">
            {resumed > 0 && !failed && <Button size="sm" variant="secondary" title={`Continued at ${clock(resumed)}`} onClick={() => { setResumed(0); watchFrom(0); }}><RotateCcw />Start over</Button>}
            {moments.length > 0 ? !failed && (
              <>
                <Button size="icon" variant="secondary" className="size-8" title="Previous moment (P)" aria-label="Previous moment" disabled={previous === undefined} onClick={keys.p}><SkipBack /></Button>
                <Button size="sm" variant="secondary" disabled={next === undefined} onClick={keys.n}><SkipForward />Next moment<Key>N</Key></Button>
              </>
            ) : ai && length > 180 && (
              <Button size="sm" variant="secondary" disabled={finding} onClick={() => void find()}>{finding ? <Loader2 className="animate-spin" /> : <Sparkles />}{finding ? 'Finding the key moments' : 'Find the key moments'}</Button>
            )}
            {peak !== null && <Button size="sm" variant="secondary" onClick={() => watchFrom(peak)}><TrendingUp />Most replayed <span className="font-normal text-moment">{clock(peak)}</span></Button>}
            {line && !line.shown && <Button size="sm" variant="secondary" aria-pressed={marked} aria-label="Highlight the line being said" title={line.text} onClick={keys.h}><Bookmark className={cn(marked && 'fill-current text-primary')} />{marked ? 'Highlighted' : 'Highlight this line'}<Key>H</Key></Button>}
          </div>
        )}
        {data && video && <div className="px-5 pb-5 text-xs"><ScreenButton video={video} transcript={data} suggest={!shownIn(data).length && nearlySilent(data, length)} /></div>}
      </div>
      <section aria-label={PANELS[panel]} className="flex min-h-0 min-w-0 flex-col gap-3 border-l bg-surface pt-3.5">
        {panels.length > 1 ? (
          <div role="tablist" aria-label="Beside the video" className="flex gap-3 border-b pr-10 pl-4 whitespace-nowrap xl:gap-5">
            {panels.map((id) => (
              <button
                key={id} type="button" role="tab" aria-selected={panel === id} onClick={() => setChosen(id)}
                className={cn('-mb-px border-b-2 border-transparent pb-2 font-medium text-muted-foreground hover:text-foreground', panel === id && 'border-primary text-foreground')}
              >
                {PANELS[id]}{id === 'moments' && <>{' '}<span className="font-normal text-muted-foreground">{moments.length}</span></>}
              </button>
            ))}
          </div>
        ) : <h3 className="px-4 text-base">Transcript</h3>}
        {panel === 'chapters' ? (
          <Passages list={chapters.map((c, i) => ({ ...c, end: chapters[i + 1]?.start ?? length }))} now={now} onPlay={watchFrom} />
        ) : panel === 'moments' ? (
          <>
            {!failed && <div className="px-4"><Check label="Play only the key moments" hint={`${hoursMinutes(moments.reduce((n, m) => n + m.end - m.start, 0))} of ${hoursMinutes(length)}`} checked={onlyKey} onChange={playOnly} /></div>}
            <Passages list={moments} now={now} onPlay={watchFrom} />
          </>
        ) : (
          <>
            {data && (busy || replacing || other || mute) && (
              <div className="space-y-3 px-4 text-xs">
                {other && !busy && <Notice className="text-sm">These captions are in {languageName(data.language)}, but the video is described in {languageName(other)}. If they make no sense, YouTube misheard it.</Notice>}
                {!other && !busy && <p className="text-muted-foreground">{mute ? 'If people speak in this video, their words can be added from the sound.' : data.local ? 'Replaces this transcript with the captions YouTube has, if any.' : 'Writes a new transcript from the sound and replaces these captions. Key moments and citation checks made from them are dropped; your highlights stay.'}</p>}
                {data.local && !busy
                  ? <Button size="sm" variant="outline" onClick={() => void restore()}>Use YouTube’s captions</Button>
                  : <SpeechButton videoId={videoId} onDone={replaced} />}
              </div>
            )}
            {data && <div className="px-4"><Input ref={search} className="bg-background" placeholder="Search in this transcript" aria-label="Search in this transcript" value={query} onChange={(e) => setQuery(e.target.value)} /></div>}
            {error && (
              <div className="space-y-4 px-4 text-xs">
                <Notice className="text-sm">{error.message}</Notice>
                {error.code === 'no_captions' && <><SpeechButton videoId={videoId} onDone={() => void load()} />{video && <ScreenButton video={video} transcript={null} />}</>}
              </div>
            )}
            {!data && !error && <div className="px-4"><Busy>Reading captions</Busy></div>}
            {data && (
              <ol
                className="min-h-0 flex-1 overflow-y-auto px-2 pb-3"
                onPointerEnter={() => { reading.current = true; }}
                onPointerLeave={() => { reading.current = false; }}
              >
                {lines.map((s) => (
                  <li key={s.i} ref={s.i === current ? here : undefined} className="group relative">
                    {!words && opening.get(s.i)?.map((c) => <h4 key={c.start} className="px-2 pt-4 pb-1 font-semibold">{c.title}</h4>)}
                    <div className="relative">
                    <button
                      type="button"
                      aria-current={s.i === current || undefined}
                      onClick={() => watchFrom(s.start)}
                      className={cn('flex w-full gap-3 rounded-md px-2 py-1 pr-8 text-left leading-relaxed hover:bg-accent', s.i === current && 'bg-moment-surface hover:bg-moment-surface')}
                    >
                      <span className="w-11 shrink-0 text-right text-moment">{clock(s.start)}</span>
                      {s.shown ? (
                        <span className="min-w-0 rounded-md border bg-background px-2 py-1 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">
                          <span className="mb-0.5 flex items-center gap-1.5 font-medium text-muted-foreground"><ScanText className="size-3.5" aria-hidden />On screen</span>
                          {s.text.replace(/^\[On screen: ([\s\S]*)\]$/, '$1')}
                        </span>
                      ) : <span className="min-w-0">{s.text}</span>}
                    </button>
                    <MarkButton text={s.text} mark={marks.find((m) => m.start === s.start)} onMark={() => void mark(s)} onNote={note} />
                    </div>
                  </li>
                ))}
                {words && !lines.length && <li className="px-2 py-6 text-center text-muted-foreground">No line contains “{query}”.</li>}
              </ol>
            )}
          </>
        )}
      </section>
    </>
  );
}

/** Parts of the video by name. The one being played is marked. */
function Passages({ list, now, onPlay }: { list: KeyMoment[]; now?: number; onPlay: (at: number) => void }) {
  return (
    <ol className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      {list.map((m) => {
        const on = now !== undefined && now >= m.start && now < m.end;
        return (
          <li key={m.start}>
            <button type="button" aria-current={on || undefined} onClick={() => onPlay(m.start)} className={cn('flex w-full gap-3 rounded-md px-2 py-2 text-left leading-relaxed hover:bg-accent', on && 'bg-moment-surface hover:bg-moment-surface')}>
              <span className="w-11 shrink-0 text-right text-moment">{clock(m.start)}</span>
              <span className="min-w-0"><span className="block font-medium">{m.title}</span><span className="block text-xs text-muted-foreground">Until {clock(m.end)}</span></span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

const Key = ({ children }: { children: ReactNode }) => <kbd aria-hidden className="ml-1 rounded border border-input px-1.5 font-sans text-xs leading-4 font-normal text-muted-foreground">{children}</kbd>;

function MarkButton({ text, mark, onMark, onNote }: { text: string; mark?: Highlight; onMark: () => void; onNote: (id: string, note: string) => Promise<void> }) {
  return (
    <>
      <button
        type="button"
        aria-pressed={!!mark}
        aria-label={`Highlight: ${text}`}
        title={mark ? 'Remove highlight' : 'Highlight this line'}
        onClick={onMark}
        className={cn('absolute top-1 right-1 grid size-6 place-items-center rounded text-muted-foreground hover:text-primary focus-visible:opacity-100', mark ? 'text-primary' : 'opacity-0 group-hover:opacity-100')}
      >
        <Bookmark className={cn('size-3.5', mark && 'fill-current')} aria-hidden />
      </button>
      {mark && (
        <input
          aria-label={`Note on: ${text}`}
          placeholder="Add a note"
          defaultValue={mark.note}
          maxLength={2000}
          onBlur={(e) => void onNote(mark.id, e.target.value.trim())}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}
          className="mb-1 ml-16 w-[calc(100%-5rem)] border-b border-input bg-transparent py-0.5 text-xs outline-none focus:border-ring"
        />
      )}
    </>
  );
}
