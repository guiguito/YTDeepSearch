import { formatDistanceToNow } from 'date-fns';

/** "2 days ago", "3 weeks ago" — accepts a date string or epoch ms. */
export function formatRelativeTime(date: string | number): string {
  return formatDistanceToNow(new Date(date), { addSuffix: true });
}

/** "Jan 15, 2024" — accepts a date string or epoch ms. */
export function formatDate(date: string | number): string {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/** "1h 5m" / "5m" from a duration in seconds. */
export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

/** Seconds from a "H:MM:SS", "MM:SS" or "SS" duration string. */
export function parseDuration(duration: string): number {
  const parts = duration.split(':').map((n) => Number(n) || 0).reverse();
  const [seconds = 0, minutes = 0, hours = 0] = parts;
  return hours * 3600 + minutes * 60 + seconds;
}
