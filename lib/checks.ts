import { useMemo } from 'react';
import type { Source } from '@/types';
import { checkCitations, type Checked } from './ai/check';
import { useApp } from './app';

/** Checks still running, by text, so the screen showing that text can wait for them. */
const running = new Map<string, Promise<Checked>>();
export const runningCheck = (markdown: string) => running.get(markdown);

export function useCheck() {
  const { settings, key, refreshCost } = useApp();
  const wanted = key.present && settings.checkCitations !== false;
  return useMemo(() => {
    const check = (markdown: string, sources: Source[], projectId: string | null = null) => {
      const already = running.get(markdown);
      if (already) return already;
      const work = checkCitations(markdown, sources, { projectId }).finally(() => {
        running.delete(markdown);
        void refreshCost();
      });
      running.set(markdown, work);
      return work;
    };
    /** After something new was written. If it fails, the text shows a button to check it. */
    const auto = (markdown: string, sources: Source[], projectId: string | null = null) => {
      if (wanted) check(markdown, sources, projectId).catch(() => {});
    };
    return { check, auto };
  }, [wanted, refreshCost]);
}
