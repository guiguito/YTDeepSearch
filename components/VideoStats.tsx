import { CalendarDays, Eye, ThumbsUp, type LucideIcon } from 'lucide-react';
import type { Video } from '@/types';
import { ago, compact, day } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Views, likes and age of a video, each behind its icon. `exact`: the date itself rather than how long ago. */
export function VideoStats({ video, exact, className }: { video: Pick<Video, 'viewCount' | 'likeCount' | 'publishedAt'>; exact?: boolean; className?: string }) {
  const { viewCount, likeCount, publishedAt } = video;
  const all: [LucideIcon, string, string, string][] = [];
  if (viewCount) all.push([Eye, compact(viewCount), ' views', `${viewCount.toLocaleString('en')} views`]);
  if (likeCount) all.push([ThumbsUp, compact(likeCount), ' likes', `${likeCount.toLocaleString('en')} likes`]);
  if (publishedAt) all.push([CalendarDays, exact ? day(publishedAt) : ago(publishedAt), '', `Published ${exact ? '' : 'around '}${day(publishedAt)}`]);
  if (!all.length) return null;
  return (
    <p className={cn('flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-foreground/85', className)}>
      {all.map(([Icon, text, unit, title]) => (
        <span key={title} title={title} className="inline-flex items-center gap-1.5 whitespace-nowrap"><Icon className="size-3.5 text-primary" aria-hidden />{text}{unit && <span className="sr-only">{unit}</span>}</span>
      ))}
    </p>
  );
}
