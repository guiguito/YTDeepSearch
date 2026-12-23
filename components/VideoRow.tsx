'use client';

import type { ReactNode } from 'react';
import { Play } from 'lucide-react';
import type { Video } from '@/types';
import { ago, clock, compact } from '@/lib/format';
import { finished, started, useWatched } from '@/lib/watched';

/** The video's picture. Clicking it plays the video in the app. */
export function Thumb({ video, onPlay, className = 'w-40' }: { video: Pick<Video, 'id' | 'title' | 'thumbnail' | 'duration'>; onPlay: () => void; className?: string }) {
  const seen = useWatched(video.id);
  const part = started(seen) && seen;
  return (
    <button type="button" aria-label={`Play ${video.title}${!part ? '' : finished(part) ? ', watched' : `, watched up to ${clock(part.at)}`}`} onClick={onPlay} className={`group relative block aspect-video shrink-0 self-start overflow-hidden rounded-md bg-muted ${className}`}>
      <img src={video.thumbnail} alt="" loading="lazy" className="size-full object-cover" />
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid aspect-square h-2/5 place-items-center rounded-full bg-black/60 text-white transition-colors group-hover:bg-primary group-hover:text-primary-foreground"><Play className="ml-[8%] size-1/2 fill-current" aria-hidden /></span>
      </span>
      <span className="absolute right-1 bottom-1.5 rounded bg-black/80 px-1 text-xs text-white">{video.duration}</span>
      {part && <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-black/50"><span className="block h-full bg-moment-dot" style={{ width: finished(part) ? '100%' : `${(part.at / part.length) * 100}%` }} /></span>}
    </button>
  );
}

export function VideoRow({ video, onPlay, children, action }: { video: Video; onPlay: () => void; children?: ReactNode; action: ReactNode }) {
  return (
    <li className="flex gap-4 py-3">
      <Thumb video={video} onPlay={onPlay} />
      <div className="min-w-0 flex-1">
        {/* The picture is the control for keyboards and screen readers; the title is a bigger target for the mouse. */}
        <p className="line-clamp-2 cursor-pointer font-medium hover:underline" onClick={onPlay}>{video.title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {video.channelName}, {compact(video.viewCount)} views{video.publishedAt ? `, ${ago(video.publishedAt)}` : ''}
        </p>
        {children}
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}
