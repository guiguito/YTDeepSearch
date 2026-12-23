'use client';

import { useState } from 'react';
import { MAX_VIDEOS, videosFor } from '@/lib/ai/research';
import { useApp } from '@/lib/app';
import { count } from '@/lib/format';
import { modelName } from '@/lib/models';
import { Field, Select } from './ui/misc';

const COUNTS = [10, 20, 30];
const BUDGETS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5];

export interface Limit { usd: number; videos: number }

/** How far research may go: in money, or in videos when it counts in a plan. `ok` is false when it could not even start. */
export function useLimit(first: Limit, reading = 0) {
  const { tool, textModel } = useApp();
  const [limit, setLimit] = useState(first);
  const videos = textModel ? videosFor(limit.usd, textModel, reading) : null;
  return { limit, setLimit, videos, atMost: tool ? limit.videos : undefined, ok: !!videos && videos >= 3 };
}

export function ResearchLimit({ limit, setLimit, videos }: ReturnType<typeof useLimit>) {
  const { tool, textModel } = useApp();
  if (tool) {
    return (
      <Field label="Videos to read, at most" htmlFor="at-most" hint={`It counts in your plan, through ${tool}. Every 10 videos take about 13 requests, some of them long.`}>
        <Select id="at-most" className="block w-32" value={limit.videos} onChange={(e) => setLimit({ ...limit, videos: Number(e.target.value) })}>
          {COUNTS.map((n) => <option key={n}>{n}</option>)}
        </Select>
      </Field>
    );
  }
  return (
    <Field
      label="Budget"
      htmlFor="limit"
      hint={videos === null ? 'The price of your model is not known yet.'
        : videos < 3 ? `Too little for ${modelName(textModel!)}. Raise it, or pick a cheaper model in Settings.`
        : `Never exceeded. Enough for ${videos === MAX_VIDEOS ? `all ${MAX_VIDEOS} videos it may read` : `at least ${count(videos, 'video')}`} with ${modelName(textModel!)}, and it usually costs less.`}
    >
      <Select id="limit" className="block w-32" value={limit.usd} onChange={(e) => setLimit({ ...limit, usd: Number(e.target.value) })}>
        {BUDGETS.map((b) => <option key={b} value={b}>${b.toFixed(2)}</option>)}
      </Select>
    </Field>
  );
}
