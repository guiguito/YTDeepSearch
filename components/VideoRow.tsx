'use client';

import type { ReactNode } from 'react';
import { Play } from 'lucide-react';
import type { Video } from '@/types';
import { ago, compact } from '@/lib/format';

/** The video's picture. Clicking it plays the video in the app. */
export function Thumb({ video, onPlay, className = 'w-40' }: { video: Pick<Video, 'title' | 'thumbnail' | 'duration'>; onPlay: () => void; className?: string }) {
  return (
    <button type="button" aria-label={`Play ${video.title}`} onClick={onPlay} className={`group relative block aspect-video shrink-0 self-start overflow-hidden rounded-md bg-muted ${className}`}>
      <img src={video.thumbnail} alt="" loading="lazy" className="size-full object-cover" />
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid aspect-square h-2/5 place-items-center rounded-full bg-black/60 text-white transition-colors group-hover:bg-primary group-hover:text-primary-foreground"><Play className="ml-[8%] size-1/2 fill-current" aria-hidden /></span>
      </span>
      <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1 text-xs text-white">{video.duration}</span>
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
