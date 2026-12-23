'use client';

import Link from '@/components/Link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Bookmark, ChartColumn, FileText, FolderOpen, Home, MessageCircleQuestion, Microscope, Loader2, Rss, Search, Settings, type LucideIcon } from 'lucide-react';
import { useApp } from '@/lib/app';
import { usd } from '@/lib/format';
import { newVideos, useJobs } from '@/lib/jobs';
import { cn } from '@/lib/utils';
import { useWorkspace } from '@/lib/workspace';
import { OpenLinks } from './OpenLinks';
import { Palette } from './Palette';
import { Setup } from './Setup';
import { Logo, Notice } from './ui/misc';

type Place = [href: string, label: string, icon: LucideIcon];
/** Where things are found, then what the user has. */
const PLACES: Place[][] = [
  [['/', 'Home', Home], ['/research', 'Deep research', Microscope], ['/ask', 'Ask', MessageCircleQuestion], ['/following', 'Following', Rss]],
  [['/projects', 'Projects', FolderOpen], ['/documents', 'Documents', FileText], ['/highlights', 'Highlights', Bookmark]],
];
const ORDER = PLACES.flat();

/** Only ever drawn in the browser, after the data is ready. */
const MOD = typeof navigator !== 'undefined' && /Mac/.test(navigator.userAgent) ? '⌘' : 'Ctrl ';

export function Shell({ children }: { children: ReactNode }) {
  const { ready, fatal, settings, monthCost } = useApp();
  const { follows, research, writing } = useJobs();
  const { phase, answer, draft } = useWorkspace();
  const news = newVideos(follows ?? []).length;
  const busy: Record<string, boolean> = {
    '/research': !!research?.running, '/ask': !!writing.answer, '/following': !!writing.brief, '/highlights': !!writing.highlights, '/documents': !!writing.convert, '/projects': phase !== 'idle' || answer !== null || !!draft,
  };
  const path = usePathname().replace(/\/$/, '') || '/';
  const router = useRouter();
  const [finding, setFinding] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      if (e.key === 'k') {
        e.preventDefault();
        // Over another window it would leave two open at once. Its own closes. One fading out does not count.
        if (!document.querySelector(':is([role=dialog], [role=alertdialog])[data-state=open]')) setFinding(true);
        else setFinding(false);
        return;
      }
      const target = e.key === ',' ? '/settings' : e.key === 'n' ? '/' : ORDER[Number(e.key) - 1]?.[0];
      if (!target) return;
      e.preventDefault();
      // Fields save when left, and navigating away does not count as leaving.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      router.push(target);
      if (target === '/') window.dispatchEvent(new Event('focus-search'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  if (fatal) return <div className="p-10"><Notice tone="error">Your local data could not be opened. {fatal}</Notice></div>;
  if (!ready) return null;
  if (!settings.setupDone) return <Setup />;

  const budget = settings.monthlyBudget ?? 0;
  const over = budget > 0 && monthCost >= budget;
  // An open project belongs to Projects.
  const active = path === '/workspace' ? '/projects' : path;
  const link = (href: string) => cn('flex items-center gap-2.5 rounded-md px-3 py-2 font-medium text-muted-foreground hover:bg-accent hover:text-foreground', active === href && 'bg-accent text-foreground [&_svg]:text-primary');
  return (
    <div className="flex h-full print:block">
      <nav aria-label="Main" className="no-print flex w-52 shrink-0 flex-col border-r bg-surface p-3">
        <Link href="/" className="mb-3 flex items-center gap-2.5 rounded-md px-2 py-1.5">
          <Logo className="size-9" />
          <span className="text-[0.95rem] leading-tight font-semibold tracking-tight">YT DeepSearch</span>
        </Link>
        <button type="button" aria-keyshortcuts="Meta+K Control+K" onClick={() => setFinding(true)} className="mb-3 flex h-9 items-center gap-2.5 rounded-md border border-input bg-background px-3 text-muted-foreground hover:text-foreground">
          <Search className="size-4" aria-hidden />Find<kbd aria-hidden className="ml-auto font-sans text-xs">{MOD}K</kbd>
        </button>
        {PLACES.map((places, i) => (
          <ul key={i} className={cn('space-y-0.5', i > 0 && 'mt-3 border-t pt-3')}>
            {places.map(([href, label, Icon]) => (
              <li key={href}>
                <Link href={href} aria-current={active === href ? 'page' : undefined} className={link(href)}>
                  <Icon className="size-4" aria-hidden />
                  {label}
                  {busy[href] ? <Loader2 className="ml-auto size-3.5 animate-spin text-primary" aria-label="Working" />
                    : href === '/following' && news > 0 && <span className="ml-auto rounded-full bg-primary px-1.5 text-xs leading-5 text-primary-foreground"><span className="sr-only">New videos: </span>{news}</span>}
                </Link>
              </li>
            ))}
          </ul>
        ))}
        <div className="mt-auto space-y-0.5 pt-3">
          <Link href="/usage" title="AI cost this month" aria-current={active === '/usage' ? 'page' : undefined} className={link('/usage')}>
            <ChartColumn className="size-4" aria-hidden />Usage
            <span className={cn('ml-auto text-xs font-normal', over && 'text-warning')}>{usd(monthCost)}{budget > 0 && ` of ${usd(budget)}`}</span>
          </Link>
          {budget > 0 && (
            <div className="px-3 pb-1.5 text-xs text-warning">
              <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-border">
                <span className={cn('block h-full rounded-full', over ? 'bg-warning' : 'bg-primary')} style={{ width: `${Math.min(100, (monthCost / budget) * 100)}%` }} />
              </span>
              {over && <p className="mt-1">Monthly budget reached</p>}
            </div>
          )}
          <Link href="/settings" aria-current={active === '/settings' ? 'page' : undefined} className={link('/settings')}><Settings className="size-4" aria-hidden />Settings</Link>
        </div>
      </nav>
      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
      <OpenLinks />
      <Palette open={finding} onOpenChange={setFinding} />
    </div>
  );
}
