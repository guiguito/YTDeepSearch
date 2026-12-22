import type { Bucket, Usage } from '@/types';

export const PERIODS = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['month', 'This month'], ['all', 'All time']] as const;
export type Period = (typeof PERIODS)[number][0];

export function periodStart(period: Period, now = new Date()): number | undefined {
  if (period === 'all') return undefined;
  if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - Number(period) + 1).getTime();
}

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const date = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

export interface Column { key: string; label: string; cost: number; calls: number }

/** One column per day with the empty days filled in, or per month once days would be too thin to read. */
export function columns(byDay: Bucket[], from: number | undefined, now = new Date()): Column[] {
  if (!byDay.length) return [];
  const start = from === undefined ? date(byDay[0].key) : new Date(from);
  const costs = new Map(byDay.map((b) => [b.key, b]));
  const days: Column[] = [];
  // Stepping by calendar day, not by 24 hours, survives clock changes.
  for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d <= now; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const b = costs.get(key(d));
    days.push({ key: key(d), label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), cost: b?.cost ?? 0, calls: b?.calls ?? 0 });
  }
  if (days.length <= 92) return days;
  const months = new Map<string, Column>();
  for (const d of days) {
    const k = d.key.slice(0, 7);
    const m = months.get(k) ?? { key: k, label: date(d.key).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }), cost: 0, calls: 0 };
    m.cost += d.cost;
    m.calls += d.calls;
    months.set(k, m);
  }
  return [...months.values()];
}

/** A round axis maximum at or above `max`: 1, 2 or 5 times a power of ten. */
export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 5, 10].find((m) => m * p >= max * 0.999999) ?? 10) * p;
}

export const csvRow = (u: Usage) => ({
  time: new Date(u.createdAt).toISOString(),
  feature: u.feature,
  kind: u.kind,
  model: u.model,
  provider: u.provider,
  project: u.projectName,
  status: u.status,
  cost_usd: u.cost,
  prompt_tokens: u.promptTokens,
  completion_tokens: u.completionTokens,
  reasoning_tokens: u.reasoningTokens,
  cached_tokens: u.cachedTokens,
  duration_ms: u.durationMs,
  generation_id: u.generationId,
  error: u.error,
});
