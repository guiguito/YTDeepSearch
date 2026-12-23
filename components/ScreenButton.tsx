'use client';

import { useState } from 'react';
import { Loader2, ScanText } from 'lucide-react';
import { toast } from 'sonner';
import type { Transcript, Video } from '@/types';
import { nearlySilent, nothingShown, screenCost, screenNeeds, shownIn } from '@/lib/ai/screen';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { count, parseDuration, usd } from '@/lib/format';
import { useJobs } from '@/lib/jobs';
import { CLIS, toolOf } from '@/lib/providers';
import { TRANSCRIPT, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { Button } from './ui/button';

const STAGES = { video: 'Fetching the picture', choosing: 'Choosing what to read', reading: 'Reading the screen' };
interface One { video: Video; transcript: Transcript | null }

/** What it may cost at most, in the words of whoever is billed. */
function useCost() {
  const { settings, textModel } = useApp();
  const tool = toolOf(settings);
  return (all: One[]) => {
    if (tool) return `Counts in your ${CLIS[tool].plan}.`;
    if (!textModel || (!textModel.promptPrice && !textModel.id.endsWith(':free'))) return 'The price of your model is unknown.';
    const most = all.reduce((n, { video, transcript }) => { const s = parseDuration(video.duration); return n + screenCost(textModel, nearlySilent(transcript, s), s); }, 0);
    return `Costs ${usd(most)} at most, and usually less.`;
  };
}

/** Reads what a video shows but nobody says. Says what it costs first, and runs only when told to. */
export function ScreenButton({ video, transcript, suggest }: One & { suggest?: boolean }) {
  const { ai, aiNeeds, settings, textModel } = useApp();
  const { screens, watchScreens, stopScreen } = useJobs();
  const cost = useCost();
  const [asking, setAsking] = useState(false);
  const now = screens[video.id];
  const looked = useLoad(() => nothingShown(video.id), [video.id, now === undefined]);
  const shown = shownIn(transcript).length;
  if (now !== undefined) {
    const label = now ? STAGES[now.stage] : 'Waiting for its turn';
    return (
      <div className="flex max-w-md items-center gap-2 text-foreground">
        <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          {label}{now?.percent !== undefined ? `, ${now.percent}%` : ''}
          {now && <progress className="mt-1 block h-1 w-full accent-primary" aria-label={label} max={100} value={now.percent} />}
        </span>
        <Button size="sm" variant="ghost" onClick={() => stopScreen(video.id)}>Stop</Button>
      </div>
    );
  }
  if (shown) {
    const remove = async () => {
      try {
        await backend.saveScreen(video.id, []);
        window.dispatchEvent(new CustomEvent(TRANSCRIPT, { detail: video.id }));
      } catch (e) {
        toast.error('Nothing was removed', { description: errorMessage(e) });
      }
    };
    return <p className="text-muted-foreground">{count(shown, 'note')} on what’s on screen, in the transcript. <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => void remove()}>Remove</button></p>;
  }
  if (looked.data === null) return null;
  if (looked.data) return <p className="text-muted-foreground">Nothing on screen adds to what is said.</p>;
  const needs = ai ? screenNeeds(settings, textModel, parseDuration(video.duration)) : aiNeeds;
  if (!asking) {
    return (
      <div className="space-y-1">
        <Button size="sm" variant="outline" disabled={!!needs} onClick={() => setAsking(true)}><ScanText />Read what’s on screen</Button>
        {(needs || suggest) && <p className="text-muted-foreground">{needs ?? 'Next to nothing is said in this video, but AI can read its picture.'}</p>}
      </div>
    );
  }
  return (
    <div role="group" aria-label="Read what’s on screen" className="max-w-2xl space-y-2 rounded-md border bg-background p-3">
      <p>AI looks for code, charts, slides and quantities that are shown but not said, and adds them to the transcript. {cost([{ video, transcript }])} Done once, then kept.</p>
      <div className="flex gap-2">
        <Button size="sm" autoFocus onClick={() => { setAsking(false); void watchScreens([video]); }}>Read it</Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
      </div>
    </div>
  );
}

/** The same for every video of the project that was not read yet. */
export function ScreensButton() {
  const ws = useWorkspace();
  const { ai, settings, textModel } = useApp();
  const { screens, watchScreens, stopScreen } = useJobs();
  const cost = useCost();
  const [asking, setAsking] = useState(false);
  const running = ws.selected.filter((v) => screens[v.id] !== undefined);
  const looked = useLoad(async () => new Set((await Promise.all(ws.selected.map(async (v) => (await nothingShown(v.id)) ? v.id : ''))).filter(Boolean)), [ws.selected, running.length]);
  const open: One[] = ws.selected.flatMap((video) => {
    const t = ws.transcripts[video.id];
    const transcript = t?.status === 'ready' ? t.data : null;
    const readable = transcript || (t?.status === 'error' && t.code === 'no_captions');
    return readable && !looked.data?.has(video.id) && !shownIn(transcript).length && !screenNeeds(settings, textModel, parseDuration(video.duration)) ? [{ video, transcript }] : [];
  });
  if (running.length > 1) return <p className="mt-3 text-xs"><Button size="sm" variant="ghost" onClick={() => running.forEach((v) => stopScreen(v.id))}>Stop reading {running.length} videos</Button></p>;
  if (!ai || !looked.data || running.length || open.length < 2) return null;
  if (!asking) return <p className="mt-3"><Button size="sm" variant="ghost" onClick={() => setAsking(true)}><ScanText />Read what’s on screen in {open.length} videos</Button></p>;
  return (
    <div role="group" aria-label="Read what’s on screen in all videos" className="mt-3 max-w-md space-y-2 rounded-md border bg-background p-3 text-xs">
      <p>AI looks through {open.length} videos, one after the other, for what is shown but not said. {cost(open)}</p>
      <div className="flex gap-2">
        <Button size="sm" autoFocus onClick={() => { setAsking(false); void watchScreens(open.map((o) => o.video)); }}>Read them</Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
      </div>
    </div>
  );
}
