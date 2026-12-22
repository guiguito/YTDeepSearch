'use client';

import { memo, useMemo } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Source } from '@/types';
import { CITE, citedMoments, linkCitations } from '@/lib/citations';
import { clock, parseDuration } from '@/lib/format';
import type { Moment } from './TranscriptDialog';
import { External } from './ui/misc';

type Open = (moment: Moment) => void;

/** Markdown whose [n @ m:ss] citations open the transcript at that moment. */
export const Cited = memo(function Cited({ markdown, sources, onOpen }: { markdown: string; sources: Source[]; onOpen: Open }) {
  const linked = useMemo(() => linkCitations(markdown, sources), [markdown, sources]);
  return (
    <div className="doc">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => (url.startsWith(CITE) ? url : defaultUrlTransform(url))}
        components={{
          // A remote image in a model's answer could be used to leak what it read.
          img: ({ alt }) => <span className="text-muted-foreground">{alt}</span>,
          table: ({ children }) => <div className="table"><table>{children}</table></div>,
          a: ({ href = '', children }) => {
            if (!href.startsWith(CITE)) return /^https:/.test(href) ? <External href={href} className="link">{children}</External> : <>{children}</>;
            const [n, t] = href.slice(CITE.length).split(':');
            const source = sources[Number(n) - 1];
            if (!source) return <>{children}</>;
            const seconds = t === undefined ? undefined : Number(t);
            return (
              <button
                type="button"
                title={source.title}
                aria-label={`Source ${n}${seconds === undefined ? '' : ` at ${clock(seconds)}`}: ${source.title}`}
                onClick={() => onOpen({ videoId: source.videoId, title: source.title, seconds })}
                className="mx-0.5 inline-flex items-baseline gap-1 rounded bg-moment-surface px-1.5 text-xs leading-5 font-medium text-moment tabular-nums hover:underline"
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
              <span className="w-4 shrink-0 font-semibold text-moment tabular-nums">{i + 1}</span>
              <button type="button" onClick={() => onOpen({ videoId: s.videoId, title: s.title })} className="min-w-0 flex-1 text-left font-medium hover:underline">
                <span className="line-clamp-2">{s.title}</span>
              </button>
            </div>
            <p className="ml-6 truncate text-xs text-muted-foreground">{s.channelName}, {s.duration}</p>
            {length > 0 && (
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
