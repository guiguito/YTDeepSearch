'use client';

import type { ReactNode } from 'react';
import type { Video } from '@/types';
import { videoUrl } from '@/lib/citations';
import { ago, compact } from '@/lib/format';
import { External } from './ui/misc';

export function Thumb({ video, className = 'w-40' }: { video: Pick<Video, 'thumbnail' | 'duration'>; className?: string }) {
  return (
    <span className={`relative block aspect-video shrink-0 overflow-hidden rounded-md bg-muted ${className}`}>
      <img src={video.thumbnail} alt="" loading="lazy" className="size-full object-cover" />
      <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1 text-xs text-white tabular-nums">{video.duration}</span>
    </span>
  );
}

export function VideoRow({ video, children, action }: { video: Video; children?: ReactNode; action: ReactNode }) {
  return (
    <li className="flex gap-4 py-3">
      <External href={videoUrl(video.id)} tabIndex={-1} aria-hidden><Thumb video={video} /></External>
      <div className="min-w-0 flex-1">
        <External href={videoUrl(video.id)} className="line-clamp-2 font-medium hover:underline">{video.title}</External>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {video.channelName}, {compact(video.viewCount)} views{video.publishedAt ? `, ${ago(video.publishedAt)}` : ''}
        </p>
        {children}
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}
