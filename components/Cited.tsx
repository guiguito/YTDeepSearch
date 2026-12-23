'use client';

import { memo, useMemo } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Source } from '@/types';
import type { Verdict } from '@/lib/ai/check';
import { CITE, citedMoments, linkCitations } from '@/lib/citations';
import { clock, parseDuration } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Moment } from './VideoDialog';
import { External } from './ui/misc';

type Open = (moment: Moment) => void;

interface Node { type: string; tagName?: string; children?: Node[]; properties?: Record<string, unknown>; position?: { start: { line: number }; end: { line: number } } }
/** Tells each block, and each item of a list, which lines of the Markdown it came from. */
const withLines = () => (tree: Node) => {
  for (const n of tree.children ?? []) {
    for (const el of [n, ...(/^[uo]l$/.test(n.tagName ?? '') ? n.children! : [])]) {
      if (el.type === 'element' && el.position) el.properties = { ...el.properties, dataLines: `${el.position.start.line}-${el.position.end.line}` };
    }
  }
};
const lineCount = (s: string) => s.split('\n').length;

/** Markdown whose [n @ m:ss] citations play the video from that moment. */
export const Cited = memo(function Cited({ markdown, sources, onOpen, verdicts }: { markdown: string; sources: Source[]; onOpen: Open; verdicts?: (Verdict | null)[] }) {
  const linked = useMemo(() => linkCitations(markdown, sources), [markdown, sources]);
  // A citation broken over two lines is joined above, and would shift every line after it.
  const traced = lineCount(linked) === lineCount(markdown);
  return (
    <div className="doc">
      <ReactMarkdown
        rehypePlugins={traced ? [withLines] : []}
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => (url.startsWith(CITE) ? url : defaultUrlTransform(url))}
        components={{
          // A remote image in a model's answer could be used to leak what it read.
          img: ({ alt }) => <span className="text-muted-foreground">{alt}</span>,
          table: ({ children, ...props }) => <div className="table" data-lines={(props as Record<string, unknown>)['data-lines']}><table>{children}</table></div>,
          a: ({ href = '', children }) => {
            if (!href.startsWith(CITE)) return /^https:/.test(href) ? <External href={href} className="link">{children}</External> : <>{children}</>;
            const [n, t, i] = href.slice(CITE.length).split(':');
            const source = sources[Number(n) - 1];
            if (!source) return <>{children}</>;
            const seconds = t === undefined ? undefined : Number(t);
            const verdict = i === undefined ? null : verdicts?.[Number(i)];
            const weak = !!verdict && verdict.verdict !== 'yes';
            const doubt = weak ? `May not hold up. ${verdict.reason}` : '';
            return (
              <button
                type="button"
                title={weak ? doubt : source.title}
                aria-label={`Source ${n}${seconds === undefined ? '' : ` at ${clock(seconds)}`}: ${source.title}${weak ? `. ${doubt}` : ''}`}
                onClick={() => onOpen({ videoId: source.videoId, title: source.title, seconds })}
                className={cn('mx-0.5 inline-flex items-baseline gap-1 rounded px-1.5 text-xs leading-5 font-medium hover:underline', weak ? 'bg-warning-surface text-warning underline decoration-dotted underline-offset-2' : 'bg-moment-surface text-moment')}
              >
                <span>{n}</span>{seconds !== undefined && <span className="font-normal">{clock(seconds)}</span>}
              </button>
            );
          },
        }}
      >
        {linked}
      </ReactMarkdown>
    </div>
  );
});

/** Each source as a line as long as the video, with a dot at every moment the text relies on. */
export function SourceTimelines({ markdown, sources, onOpen }: { markdown: string; sources: Source[]; onOpen: Open }) {
  const moments = useMemo(() => citedMoments(markdown, sources), [markdown, sources]);
  return (
    <ol className="space-y-5">
      {sources.map((s, i) => {
        const length = parseDuration(s.duration || '0');
        return (
          <li key={s.videoId}>
            <div className="flex items-baseline gap-2">
              <span className="w-4 shrink-0 font-semibold text-moment">{i + 1}</span>
              <button type="button" onClick={() => onOpen({ videoId: s.videoId, title: s.title })} className="min-w-0 flex-1 text-left font-medium hover:underline">
                <span className="line-clamp-2">{s.title}</span>
              </button>
            </div>
            <p className="ml-6 truncate text-xs text-muted-foreground">{s.channelName}, {s.duration}</p>
            {length > 0 && moments[i].length > 0 && (
              <div className="no-print relative mt-2 mr-1.5 ml-6 h-4" role="group" aria-label={`Moments used from source ${i + 1}`}>
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded bg-border" />
                {moments[i].map((t) => (
                  <button
                    key={t}
                    type="button"
                    title={clock(t)}
                    aria-label={`Open at ${clock(t)}`}
                    onClick={() => onOpen({ videoId: s.videoId, title: s.title, seconds: t })}
                    style={{ left: `${(t / length) * 100}%` }}
                    className="group absolute top-0 grid size-4 -translate-x-1/2 place-items-center hover:z-10"
                  >
                    <span className="size-2.5 rounded-full bg-moment-dot ring-2 ring-background transition-transform group-hover:scale-140" />
                  </button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
