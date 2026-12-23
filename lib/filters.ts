import type { Filters, Video } from '@/types';
import { parseDuration } from './format';

export const NO_FILTERS: Filters = { length: '', date: '', sort: '' };
export const narrowed = (f: Filters) => !!(f.length || f.date || f.sort);

/** YouTube only says "1 week ago", so a little more than each. */
const DAYS = { week: 7.5, month: 31.5, year: 366 };
const fits: Record<Exclude<Filters['length'], ''>, (seconds: number) => boolean> = {
  short: (s) => s < 240,
  medium: (s) => s >= 240 && s <= 1200,
  long: (s) => s > 1200,
};

/** YouTube narrows its own searches, except that it ignores "newest". Channels and playlists are narrowed here. */
export function arrange(videos: Video[], f: Filters, list = false, now = Date.now()): Video[] {
  let out = videos;
  if (list) {
    const { length, date } = f;
    if (length) out = out.filter((v) => fits[length](parseDuration(v.duration)));
    if (date) out = out.filter((v) => !!v.publishedAt && now - v.publishedAt <= DAYS[date] * 86_400_000);
    if (f.sort === 'views') out = out.toSorted((a, b) => b.viewCount - a.viewCount);
  }
  return f.sort === 'newest' ? out.toSorted((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0)) : out;
}
