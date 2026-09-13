/**
 * Per-user request budget, bucketed by what a route actually costs.
 *
 * ponytail: in-memory and per-instance. apphosting.yaml runs maxInstances: 10 at
 * concurrency 80 with minInstances: 0, so the real ceiling is up to 10x the
 * nominal limit and counters reset on every cold start. That is fine for abuse
 * and runaway-cost control, which is the whole point here. If exact budgets ever
 * matter, swap the Map for a Firestore counter doc keyed the same way.
 */
type Bucket = 'ai-heavy' | 'ai-light' | 'youtube' | 'cheap';

const LIMITS: Record<Bucket, number> = {
  'ai-heavy': 40, // generate/chat streams, illustration generation
  'ai-light': 120, // small JSON helper calls
  youtube: 200, // YouTube Data API quota is the scarce resource
  cheap: 600, // free proxies and metadata writes
};

const WINDOW_MS = 60 * 60 * 1000;
const MAX_ENTRIES = 10_000;

const counters = new Map<string, { count: number; resetAt: number }>();

function prune(now: number) {
  for (const [key, entry] of counters) {
    if (entry.resetAt <= now) counters.delete(key);
  }
  // Hard cap so one instance holding many uids cannot grow without bound.
  if (counters.size > MAX_ENTRIES) {
    const excess = counters.size - MAX_ENTRIES;
    let dropped = 0;
    for (const key of counters.keys()) {
      counters.delete(key);
      if (++dropped >= excess) break;
    }
  }
}

/** Returns a 429 Response when the caller is over budget, otherwise null. */
export function rateLimit(uid: string, bucket: Bucket): Response | null {
  const now = Date.now();
  prune(now);

  const key = `${uid}:${bucket}`;
  const entry = counters.get(key);

  if (!entry || entry.resetAt <= now) {
    counters.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return null;
  }

  if (entry.count >= LIMITS[bucket]) {
    const minutes = Math.max(1, Math.ceil((entry.resetAt - now) / 60000));
    return new Response(
      JSON.stringify({
        success: false,
        error: { message: `Rate limit reached. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`, code: 'RATE_LIMITED' },
      }),
      { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': String(Math.ceil((entry.resetAt - now) / 1000)) } }
    );
  }

  entry.count += 1;
  return null;
}
