'use client';

import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import type { CitationSource } from '@/types';
import { CITATION_PROTOCOL, linkifyCitations, toCitationSources, youtubeUrl } from '@/lib/utils/citations';

export type { CitationSource };
export { toCitationSources, linkifyCitations };

function CitationChip({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href.slice(CITATION_PROTOCOL.length)}
      target="_blank"
      rel="noopener noreferrer"
      title="Open the source video at this moment"
      className="inline-flex items-center gap-0.5 align-baseline mx-0.5 px-1.5 py-0 rounded
        text-[0.7em] font-medium leading-normal no-underline
        bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100
        dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800 dark:hover:bg-blue-900
        transition-colors"
    >
      {children}
    </a>
  );
}

interface CitedMarkdownProps {
  content: string;
  sources?: CitationSource[];
  /** Renders the numbered Sources legend. Needs titles, so off where we only have ids. */
  showLegend?: boolean;
}

export function CitedMarkdown({ content, sources = [], showLegend = false }: CitedMarkdownProps) {
  const linked = useMemo(() => linkifyCitations(content, sources), [content, sources]);

  const components = useMemo(
    () => ({
      // node is destructured out: react-markdown v10 passes it and React warns
      // about it reaching the DOM.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- node must be destructured away so react-markdown does not leak it to the DOM
      a({ node, href, children, ...rest }: React.ComponentPropsWithoutRef<'a'> & { node?: unknown }) {
        if (typeof href === 'string' && href.startsWith(CITATION_PROTOCOL)) {
          return <CitationChip href={href}>{children}</CitationChip>;
        }
        return (
          <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>
            {children}
          </a>
        );
      },
    }),
    []
  );

  return (
    <>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {linked}
      </ReactMarkdown>

      {showLegend && sources.length > 0 && (
        <div className="not-prose mt-6 pt-4 border-t border-slate-200 dark:border-slate-700">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
            Sources
          </p>
          <ol className="space-y-1">
            {sources.map((source, i) => (
              <li key={source.videoId} className="text-sm text-slate-600 dark:text-slate-400 flex gap-2">
                <span className="text-slate-400 dark:text-slate-500 tabular-nums">[{i + 1}]</span>
                <a
                  href={youtubeUrl(source)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  {source.title || source.videoId}
                  {source.channelName && (
                    <span className="text-slate-400 dark:text-slate-500"> — {source.channelName}</span>
                  )}
                </a>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
