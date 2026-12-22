'use client';

import { Loader2, Mic } from 'lucide-react';
import { backend } from '@/lib/backend';
import { useJobs } from '@/lib/jobs';
import { useLoad } from '@/lib/useLoad';
import { Button } from './ui/button';

const STAGES = { model: 'Downloading the speech model', audio: 'Fetching the sound', speech: 'Listening' };

/** For a video without captions: writes them from its sound, on this computer. */
export function SpeechButton({ videoId, onDone }: { videoId: string; onDone: () => void }) {
  const { speech, transcribe, stopSpeech } = useJobs();
  const ready = useLoad(() => backend.speechReady(), []);
  const now = speech[videoId];
  if (now !== undefined) {
    const label = now ? STAGES[now.stage] : 'Waiting for its turn';
    return (
      <div className="flex items-center gap-2 text-foreground">
        <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          {label}{now && now.stage !== 'audio' ? `, ${now.percent}%` : ''}
          {now && <progress className="mt-1 block h-1 w-full accent-primary" aria-label={label} max={100} value={now.stage === 'audio' ? undefined : now.percent} />}
        </span>
        <Button size="sm" variant="ghost" onClick={() => stopSpeech(videoId)}>Stop</Button>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <Button size="sm" variant="outline" onClick={() => void transcribe(videoId).then((t) => t && onDone())}><Mic />Transcribe on this computer</Button>
      <p className="text-muted-foreground">Free and private.{ready.data === false && ' The first time downloads a 190 MB speech model.'}</p>
    </div>
  );
}
