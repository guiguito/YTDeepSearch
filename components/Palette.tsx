'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  Bookmark, ChartColumn, FileText, FolderOpen, Home, MessageCircleQuestion, Microscope, Moon, Play, Quote, RefreshCw, Rss, Search, Settings, Sun, type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Hit } from '@/types';
import { typeName } from '@/lib/ai/contentTypes';
import { useApp } from '@/lib/app';
import { backend } from '@/lib/backend';
import { docHref } from '@/lib/documents';
import { clock, count } from '@/lib/format';
import { useJobs } from '@/lib/jobs';
import { fits, snippet } from '@/lib/palette';
import { useLoad } from '@/lib/useLoad';
import { useOpenTopic } from '@/lib/useOpenTopic';
import { cn } from '@/lib/utils';
import { HitText } from './HitText';
import { isListLink, isVideoLink } from './SearchBox';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { VideoDialog, type Moment } from './VideoDialog';

interface Item { id: string; icon: LucideIcon; label: ReactNode; hint?: string; run: () => void }
interface Section { name: string; items: Item[] }

/** Finds anything in the app, and does things, from the keyboard. */
export function Palette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [moment, setMoment] = useState<Moment | null>(null);
  // Whatever was chosen decides where the focus goes, not the button that opened this.
  const chose = useRef(false);
  const choose = (run: () => void) => {
    chose.current = true;
    onOpenChange(false);
    run();
  };
  const topic = useOpenTopic();
  useEffect(() => { if (topic.error) toast.error('That link could not be opened', { description: topic.error }); }, [topic.error]);
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => { if (chose.current) e.preventDefault(); chose.current = false; }}
          className="top-[12vh] flex max-h-[70vh] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
        >
          <DialogTitle className="sr-only">Find anything</DialogTitle>
          <Finder choose={choose} onPlay={setMoment} onTopic={topic.go} />
        </DialogContent>
      </Dialog>
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
    </>
  );
}

function Finder({ choose, onPlay, onTopic }: { choose: (run: () => void) => void; onPlay: (m: Moment) => void; onTopic: (text: string) => void }) {
  const id = useId();
  const router = useRouter();
  const { key, save } = useApp();
  const { askLibrary, checkFollows, writing } = useJobs();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const [said, setSaid] = useState<{ q: string; hits: Hit[] }>({ q: '', hits: [] });
  const here = useRef<HTMLLIElement>(null);
  const saved = useLoad(async () => {
    const [projects, documents, videos] = await Promise.all([backend.projects(), backend.contents(), backend.libraryVideos()]);
    return { projects, documents, videos };
  }, []);
  const q = text.trim();

  useEffect(() => {
    if (q.length < 3) return;
    let on = true;
    const timer = setTimeout(() => backend.searchLibrary(q, { limit: 6 }).then((hits) => on && setSaid({ q, hits }), () => {}), 120);
    return () => { on = false; clearTimeout(timer); };
  }, [q]);

  const to = (path: string) => () => router.push(path);
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const actions: (Item & { label: string; also?: string })[] = [
    { id: 'new', icon: Home, label: 'Search a new topic', also: 'home youtube', run: () => { router.push('/'); window.dispatchEvent(new Event('focus-search')); } },
    { id: 'ask', icon: MessageCircleQuestion, label: 'Ask your library', run: to('/ask') },
    { id: 'research', icon: Microscope, label: 'Start a deep research', run: to('/research') },
    { id: 'following', icon: Rss, label: 'Following', also: 'channels topics news brief', run: to('/following') },
    { id: 'check', icon: RefreshCw, label: 'Check for new videos', also: 'following refresh', run: () => { router.push('/following'); void checkFollows(); } },
    { id: 'projects', icon: FolderOpen, label: 'Projects', run: to('/projects') },
    { id: 'documents', icon: FileText, label: 'Documents', also: 'library reports written', run: to('/documents') },
    { id: 'highlights', icon: Bookmark, label: 'Highlights', also: 'notes library', run: to('/highlights') },
    { id: 'usage', icon: ChartColumn, label: 'Usage', also: 'cost spending money', run: to('/usage') },
    { id: 'settings', icon: Settings, label: 'Settings', also: 'key model budget backup assistants mcp claude', run: to('/settings') },
    { id: 'theme', icon: dark ? Sun : Moon, label: dark ? 'Use the light theme' : 'Use the dark theme', also: 'mode appearance', run: () => void save({ theme: dark ? 'light' : 'dark' }).catch(() => toast.error('The theme was not saved')) },
  ];

  const { projects = [], documents = [], videos = [] } = saved.data ?? {};
  const link = isVideoLink(q) || isListLink(q);
  const act: Section = { name: 'Actions', items: link ? [] : actions.filter((a) => !q || fits(q, a.label, a.also)).slice(0, q ? 4 : undefined) };
  const sections: Section[] = [
    ...(q ? [act] : []),
    { name: q ? 'Projects' : 'Recent projects', items: projects.filter((p) => fits(q, p.name, p.topic)).slice(0, q ? 5 : 3).map((p) => ({ id: `p${p.id}`, icon: FolderOpen, label: p.name, hint: count(p.videos.length, 'video'), run: to(`/workspace?project=${p.id}`) })) },
    { name: 'Documents', items: !q ? [] : documents.filter((d) => fits(q, d.title, d.topic)).slice(0, 5).map((d) => ({ id: `d${d.id}`, icon: FileText, label: d.title, hint: typeName(d.typeId), run: to(docHref(d)) })) },
    { name: 'Videos', items: !q ? [] : videos.filter((v) => fits(q, v.title, v.channelName)).slice(0, 5).map((v) => ({ id: `v${v.id}`, icon: Play, label: v.title, hint: v.channelName, run: () => onPlay({ videoId: v.id, title: v.title }) })) },
    { name: 'Said in a video', items: q.length < 3 || said.q !== q ? [] : said.hits.map((h) => ({ id: `h${h.videoId}${h.start}`, icon: Quote, label: <HitText text={snippet(h.text)} />, hint: `${h.video.title}, ${clock(h.start)}`, run: () => onPlay({ videoId: h.videoId, title: h.video.title, seconds: Math.floor(h.start) }) })) },
    { name: 'Go further', items: !q ? [] : [
      { id: 'youtube', icon: Search, label: link ? 'Open this link in a new project' : `Search YouTube for “${q}”`, run: () => onTopic(q) },
      ...(key.present && !link && !writing.answer ? [{ id: 'answer', icon: MessageCircleQuestion, label: `Answer “${q}” from your library`, hint: 'With AI', run: () => { router.push('/ask'); void askLibrary(q); } }] : []),
    ] },
    // With nothing typed, Enter goes back to the last project.
    ...(q ? [] : [act]),
  ].filter((s) => s.items.length);
  const items = sections.flatMap((s) => s.items);
  // Results arrive while typing, so the place in the list may be gone.
  const at = Math.min(active, items.length - 1);

  useEffect(() => { here.current?.scrollIntoView({ block: 'nearest' }); }, [at]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || !items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(items[at].run);
    }
  };
  return (
    <>
      <div className="relative shrink-0 border-b">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="text" role="combobox" aria-label="Find anything" aria-expanded aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={items[at] && `${id}-${items[at].id}`}
          autoFocus autoComplete="off" maxLength={300} placeholder="Find a project, a document, a video or something said in one" value={text}
          onChange={(e) => { setText(e.target.value); setActive(0); }} onKeyDown={onKeyDown}
          className="h-14 w-full bg-transparent pr-4 pl-12 text-base outline-none"
        />
      </div>
      <ul id={`${id}-list`} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-2">
        {sections.map((s) => (
          <li key={s.name} role="presentation">
            <p id={`${id}-${s.name}`} className="px-3 pt-2.5 pb-1 text-xs font-medium text-muted-foreground">{s.name}</p>
            <ul role="group" aria-labelledby={`${id}-${s.name}`}>
              {s.items.map((item) => {
                const on = item === items[at];
                return (
                  <li
                    key={item.id} id={`${id}-${item.id}`} ref={on ? here : undefined} role="option" aria-selected={on}
                    onPointerMove={() => !on && setActive(items.indexOf(item))} onClick={() => choose(item.run)}
                    className={cn('flex cursor-pointer items-center gap-3 rounded-md px-3 py-2', on && 'bg-accent')}
                  >
                    <item.icon className={cn('size-4 shrink-0 text-muted-foreground', on && 'text-primary')} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.hint && <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{item.hint}</span>}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
