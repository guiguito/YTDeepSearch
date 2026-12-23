import { formatDistanceToNow } from 'date-fns';

export const ago = (ms: number) => formatDistanceToNow(ms, { addSuffix: true }).replace(/^less than a minute ago$/, 'just now').replace(/^about /, '');
export const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
export const dateTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
export const compact = (n: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
export const megabytes = (bytes: number) => `${(bytes / 1e6).toLocaleString('en', { maximumFractionDigits: bytes < 1e7 ? 1 : 0 })} MB`;
export const count = (n: number, noun: string) => `${n.toLocaleString('en')} ${noun}${n === 1 ? '' : 's'}`;

/** Single calls cost fractions of a cent, so small amounts keep two significant digits. */
export function usd(n: number): string {
  if (n === 0) return '$0.00';
  if (n < 0.000001) return '<$0.000001';
  if (n < 0.01) return `$${n.toFixed(Math.min(8, 1 - Math.floor(Math.log10(n))))}`;
  return `$${n.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 3 : 2 })}`;
}
/** OpenRouter prices are per token; people compare per million. */
export const perMillion = (price: number) => (price === 0 ? 'Free' : usd(price * 1e6));

/** Seconds from "H:MM:SS", "M:SS" or "SS". */
export const parseDuration = (s: string) => s.split(':').reduce((total, part) => total * 60 + (Number(part) || 0), 0);
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  const [h, m, sec] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
export function hoursMinutes(seconds: number): string {
  const m = Math.round(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}
