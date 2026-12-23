'use client';

// The open project. Lives above the pages, so searches, answers and drafts keep
// running while the user looks at something else.
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { Filters, Icebreaker, Message, SelectedVideo, Transcript, Video } from '@/types';
import { openingQuestions, pickVideos, planSearches, relatedSearches, type SearchQuery } from './ai/tasks';
import { chatRequest, draftRequest, tooLongToChat, type Context } from './ai/write';
import { findPassages } from './ai/retrieve';
import { passageBlock } from './ai/sources';
import type { ContentType } from './ai/contentTypes';
import { useApp } from './app';
import { backend, errorCode, errorMessage } from './backend';
import { useCheck } from './checks';
import { toSources } from './citations';
import { deliver, docHref } from './documents';
import { firstHeading } from './export';
import { NO_FILTERS } from './filters';
import { count } from './format';
import { undoDelete } from './undo';
import { OUTSIDE, TRANSCRIPT } from './useLoad';

export interface Group {
  id: string;
  query: string;
  reason: string;
  videos: Video[];
  status: 'loading' | 'ready' | 'error';
  error?: string;
  exhausted?: boolean;
  /** A playlist or a channel, rather than a search. */
  list?: boolean;
}
export type TranscriptState = { status: 'loading' } | { status: 'ready'; data: Transcript } | { status: 'error'; code: string; message: string };
export type Phase = 'idle' | 'planning' | 'searching' | 'choosing';
const PAGE = 12;

interface WorkspaceState {
  topic: string;
  name: string;
  projectId: string | null;
  loading: boolean;
  error: string | null;
  phase: Phase;
  notice: string | null;
  groups: Group[];
  /** What every search here is narrowed to. */
  filters: Filters;
  /** Changes the filters and searches again. */
  refine: (change: Partial<Filters>) => void;
  related: SearchQuery[];
  selected: SelectedVideo[];
  transcripts: Record<string, TranscriptState | undefined>;
  messages: Message[];
  questions: Icebreaker[];
  /** The answer being written, or null. Empty string while the model thinks. */
  answer: string | null;
  /** The question it answers. */
  asked: string;
  chatError: { message: string; question: string } | null;
  draft: { type: ContentType; text: string } | null;
  start: (topic: string) => void;
  open: (projectId: string) => Promise<void>;
  close: () => void;
  /** Stops what a project is still writing, before it goes. No id: every project. */
  stopWork: (projectId?: string) => void;
  stopSearch: () => void;
  search: (query: string, reason?: string) => Promise<void>;
  more: (groupId: string) => Promise<void>;
  /** Opens a playlist or channel link as a list to pick from. */
  addList: (link: string) => Promise<void>;
  add: (...videos: SelectedVideo[]) => void;
  remove: (videoId: string) => void;
  retryTranscript: (videoId: string) => void;
  rename: (name: string) => Promise<void>;
  loadQuestions: () => Promise<void>;
  ask: (question: string) => Promise<void>;
  stopAnswer: () => void;
  clearChat: () => Promise<void>;
  /** Goes on when another project is opened. */
  write: (type: ContentType, instructions?: string) => Promise<void>;
  stopWriting: () => void;
  context: () => Context;
}

const Ctx = createContext<WorkspaceState | null>(null);
export const useWorkspace = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useWorkspace needs WorkspaceProvider');
  return c;
};

const EMPTY = {
  topic: '', name: '', projectId: null as string | null, loading: false, error: null as string | null, phase: 'idle' as Phase,
  notice: null as string | null, groups: [] as Group[], filters: NO_FILTERS, related: [] as SearchQuery[], selected: [] as SelectedVideo[],
  transcripts: {} as Record<string, TranscriptState | undefined>, messages: [] as Message[], questions: [] as Icebreaker[],
  answer: null as string | null, asked: '', chatError: null as { message: string; question: string } | null,
  draft: null as { type: ContentType; text: string } | null,
};
type Data = typeof EMPTY;

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { settings, ai, aiNeeds, textModel, refreshCost } = useApp();
  const { auto: check } = useCheck();
  const router = useRouter();
  const [data, setData] = useState<Data>(EMPTY);
  // The latest data, readable from async code without waiting for a render.
  const live = useRef<Data>(EMPTY);
  // Bumped whenever another project takes over. Late results of the old one are dropped.
  const session = useRef(0);
  const saving = useRef<Promise<void>>(Promise.resolve());
  const searching = useRef<AbortController | null>(null);
  // Answers and documents still being written, by project. They go on while another project is open.
  const chats = useRef(new Map<string, { abort: AbortController; asked: string; answer: string }>());
  const drafts = useRef(new Map<string, { abort: AbortController; draft: { type: ContentType; text: string } }>());

  const patch = useCallback((change: Partial<Data> | ((d: Data) => Partial<Data>)) => {
    live.current = { ...live.current, ...(typeof change === 'function' ? change(live.current) : change) };
    setData(live.current);
  }, []);
  const begin = useCallback((initial: Partial<Data>) => {
    searching.current?.abort();
    searching.current = null;
    session.current += 1;
    live.current = { ...EMPTY, ...initial };
    setData(live.current);
    return session.current;
  }, []);

  const loadTranscript = useCallback(async (id: string) => {
    const s = session.current;
    const set = (t: TranscriptState) => session.current === s && patch((d) => ({ transcripts: { ...d.transcripts, [id]: t } }));
    set({ status: 'loading' });
    try {
      set({ status: 'ready', data: await backend.transcript(id) });
    } catch (e) {
      set({ status: 'error', code: errorCode(e), message: errorMessage(e) });
    }
  }, [patch]);

  /** Saves the selection. Saves run one after another so the project is created only once. */
  const persist = useCallback(() => {
    const s = session.current;
    saving.current = saving.current.then(async () => {
      if (session.current !== s) return;
      const { projectId, selected, topic, name } = live.current;
      try {
        if (projectId) await backend.updateProject(projectId, { videos: selected });
        else if (selected.length) {
          const p = await backend.createProject(name || topic, topic || name, selected);
          if (session.current === s) patch({ projectId: p.id, name: p.name });
        }
      } catch (e) {
        toast.error('This selection was not saved', { description: errorMessage(e) });
      }
    });
  }, [patch]);

  const select = useCallback((videos: SelectedVideo[]) => {
    const have = new Set(live.current.selected.map((v) => v.id));
    const added = videos.filter((v) => !have.has(v.id));
    if (!added.length) return;
    patch((d) => ({ selected: [...d.selected, ...added], topic: d.topic || added[0].title, name: d.name || d.topic || added[0].title }));
    persist();
    for (const v of added) void loadTranscript(v.id);
  }, [patch, persist, loadTranscript]);

  const runGroup = useCallback(async (group: Group, offset: number, remember?: string): Promise<Video[]> => {
    const s = session.current;
    const { filters } = live.current;
    // Results of filters since changed are dropped, like those of a project since closed.
    const update = (change: (g: Group) => Partial<Group>) =>
      session.current === s && live.current.filters === filters && patch((d) => ({ groups: d.groups.map((g) => (g.id === group.id ? { ...g, ...change(g) } : g)) }));
    update(() => ({ status: 'loading', error: undefined }));
    try {
      const found = await backend.search(group.query, offset, remember, filters);
      update((g) => {
        const seen = new Set(g.videos.map((v) => v.id));
        return { status: 'ready', videos: [...g.videos, ...found.filter((v) => !seen.has(v.id))], exhausted: found.length === 0 };
      });
      return found;
    } catch (e) {
      update(() => ({ status: 'error', error: errorMessage(e) }));
      return [];
    }
  }, [patch]);

  const newGroup = (query: string, reason = ''): Group => ({ id: crypto.randomUUID(), query, reason, videos: [], status: 'loading' });

  const start = useCallback(async (topic: string) => {
    const s = begin({ topic, name: topic, phase: 'planning' });
    const current = () => session.current === s;
    const abort = (searching.current = new AbortController());
    let queries: SearchQuery[] = [];
    if (ai) {
      relatedSearches(topic, abort.signal).then((related) => current() && patch({ related }), () => {});
      try {
        queries = await planSearches(topic, abort.signal);
      } catch (e) {
        if (current()) patch({ notice: `AI search planning failed, so this is a plain search. ${errorMessage(e)}` });
      }
    } else {
      patch({ notice: `AI can’t plan searches and pick videos for you. ${aiNeeds}` });
    }
    if (!current()) return;
    if (abort.signal.aborted) return patch({ phase: 'idle' });
    const groups = (queries.length ? queries : [{ query: topic, reason: '' }]).map((q) => newGroup(q.query, q.reason));
    patch({ groups, phase: 'searching' });
    const results = await Promise.all(groups.map((g, i) => runGroup(g, 0, i === 0 ? topic : undefined)));
    if (!current()) return;
    const unique = [...new Map(results.flat().map((v) => [v.id, v])).values()];
    if (ai && unique.length && !abort.signal.aborted) {
      patch({ phase: 'choosing' });
      try {
        // Interleave, so every search is represented among the candidates.
        const mixed = [...new Map(Array.from({ length: PAGE }, (_, i) => results.flatMap((r) => r[i] ?? [])).flat().map((v) => [v.id, v])).values()];
        const picks = await pickVideos(mixed, topic, 3, abort.signal);
        if (current()) select(picks);
      } catch (e) {
        if (current()) patch({ notice: `AI could not pick videos, so choose your own below. ${errorMessage(e)}` });
      }
    }
    void refreshCost();
    if (current()) patch({ phase: 'idle' });
  }, [ai, aiNeeds, begin, patch, refreshCost, runGroup, select]);

  const open = useCallback(async (projectId: string) => {
    if (live.current.projectId === projectId) return;
    const s = begin({ projectId, loading: true });
    try {
      const [p, messages] = await Promise.all([backend.openProject(projectId), backend.messages(projectId)]);
      if (session.current !== s) return;
      const chat = chats.current.get(projectId);
      patch({
        topic: p.topic, name: p.name, selected: p.videos, questions: p.icebreakers, messages, loading: false,
        answer: chat?.answer ?? null, asked: chat?.asked ?? '', draft: drafts.current.get(projectId)?.draft ?? null,
      });
      for (const v of p.videos) void loadTranscript(v.id);
    } catch (e) {
      if (session.current === s) patch({ projectId: null, loading: false, error: errorMessage(e) });
    }
  }, [begin, patch, loadTranscript]);

  // An assistant may have put videos in the project that is open.
  useEffect(() => {
    const sync = async () => {
      await saving.current;
      const { projectId } = live.current;
      const saved = projectId && (await backend.projects()).find((p) => p.id === projectId);
      if (!saved || live.current.projectId !== projectId || live.current.loading) return;
      const have = new Set(live.current.selected.map((v) => v.id));
      const added = saved.videos.filter((v) => !have.has(v.id));
      if (!added.length) return;
      patch((d) => ({ selected: [...d.selected, ...added] }));
      for (const v of added) void loadTranscript(v.id);
    };
    const onChange = () => void sync().catch(() => {});
    window.addEventListener(OUTSIDE, onChange);
    return () => window.removeEventListener(OUTSIDE, onChange);
  }, [patch, loadTranscript]);

  useEffect(() => {
    const again = (e: Event) => {
      const { detail: id } = e as CustomEvent<string>;
      if (live.current.selected.some((v) => v.id === id)) void loadTranscript(id);
    };
    window.addEventListener(TRANSCRIPT, again);
    return () => window.removeEventListener(TRANSCRIPT, again);
  }, [loadTranscript]);

  const context = useCallback((): Context => ({
    topic: live.current.topic,
    videos: live.current.selected,
    transcripts: Object.fromEntries(Object.entries(live.current.transcripts).map(([id, t]) => [id, t?.status === 'ready' ? t.data : undefined])),
    settings,
    modelContext: textModel?.context ?? 0,
    projectId: live.current.projectId,
  }), [settings, textModel]);

  const ask = useCallback(async (question: string) => {
    await saving.current;
    const { projectId, name, messages: history, selected } = live.current;
    if (!projectId || chats.current.has(projectId)) return;
    const abort = new AbortController();
    const work = { abort, asked: question, answer: '' };
    chats.current.set(projectId, work);
    // The project may be closed and opened again meanwhile.
    const current = () => live.current.projectId === projectId;
    const sources = toSources(selected);
    const c = context();
    patch({ answer: '', asked: question, chatError: null });
    const watching = () => current() && location.pathname.startsWith('/workspace') && new URLSearchParams(location.search).get('tab') === 'chat';
    const show = () => router.push(`/workspace?project=${projectId}&tab=chat`);
    try {
      let found: string | undefined;
      if (tooLongToChat(c)) {
        // "And why?" only makes sense with the question before it.
        const asked = [history.findLast((m) => m.role === 'user')?.content, question].filter(Boolean).join('\n');
        const hits = await findPassages(asked, { videos: c.videos, maxChars: 40_000, projectId, signal: abort.signal });
        if (abort.signal.aborted) return;
        found = passageBlock(c.videos, hits) || undefined;
      }
      const r = await backend.generate(chatRequest(c, history, question, found), { signal: abort.signal, onText: (answer) => { work.answer = answer; if (current()) patch({ answer }); } });
      // Question and answer are saved together, so a failed answer never leaves a question without a reply.
      if (r.text) {
        if (!r.cancelled) check(r.text, sources, projectId);
        await backend.addMessage({ projectId, role: 'user', content: question, sources: [], cost: null, model: null });
        await backend.addMessage({ projectId, role: 'assistant', content: r.text, sources, cost: r.cost, model: r.model });
        const messages = await backend.messages(projectId);
        if (current()) patch({ messages });
        if (!r.cancelled) deliver('Your answer is ready', { id: `chat:${projectId}`, title: `${question} (${name})` }, () => { if (!watching()) show(); }, watching());
      }
      if (r.truncated) toast.warning('This answer hit the model’s length limit. Ask it to continue.');
    } catch (e) {
      if (current()) patch({ chatError: { message: errorMessage(e), question } });
      else if (!abort.signal.aborted) toast.error(`No answer in ${name}`, { description: errorMessage(e) });
    } finally {
      chats.current.delete(projectId);
      if (current()) patch({ answer: null });
      void refreshCost();
    }
  }, [check, context, patch, refreshCost, router]);

  const write = useCallback(async (type: ContentType, instructions?: string) => {
    await saving.current;
    const { projectId, topic, selected } = live.current;
    if (!projectId || drafts.current.has(projectId)) return;
    const abort = new AbortController();
    const work = { abort, draft: { type, text: '' } };
    drafts.current.set(projectId, work);
    const current = () => live.current.projectId === projectId;
    const request = draftRequest(context(), type, instructions);
    patch({ draft: work.draft });
    try {
      const r = await backend.generate(request, { signal: abort.signal, onText: (text) => { work.draft = { type, text }; if (current()) patch({ draft: work.draft }); } });
      if (!r.text.trim()) return;
      const saved = await backend.createContent({ projectId, typeId: type.id, title: firstHeading(r.text) || `${type.name}: ${topic}`, topic, content: r.text, sources: toSources(selected) });
      if (!r.cancelled) check(r.text, saved.sources, projectId);
      if (r.cancelled) toast.info('Stopped. What was written so far is saved.');
      if (r.truncated) toast.warning('The document hit the model’s length limit and may end early.');
      const at = new URLSearchParams(location.search);
      const waiting = current() && location.pathname.startsWith('/workspace') && at.get('tab') === 'documents' && !at.has('doc');
      deliver('Your document is ready', saved, () => router.push(docHref(saved)), waiting);
    } catch (e) {
      toast.error('The document was not written', { description: errorMessage(e) });
      backend.notify('Your document was not written', errorMessage(e));
    } finally {
      drafts.current.delete(projectId);
      if (current()) patch({ draft: null });
      void refreshCost();
    }
  }, [check, context, patch, refreshCost, router]);

  const loadingQuestions = useRef(-1);
  const loadQuestions = useCallback(async () => {
    await saving.current;
    const s = session.current;
    const { projectId, questions, topic, selected } = live.current;
    if (!projectId || questions.length || !ai || loadingQuestions.current === s) return;
    loadingQuestions.current = s;
    try {
      const found = await openingQuestions(topic, selected, projectId);
      await backend.updateProject(projectId, { icebreakers: found });
      if (session.current === s) patch({ questions: found });
    } catch {
      // Suggestions are optional: the question box still works.
    }
    void refreshCost();
  }, [ai, patch, refreshCost]);

  const value = useMemo<WorkspaceState>(() => ({
    ...data,
    start: (topic) => void start(topic),
    open,
    close: () => void begin({}),
    stopSearch: () => searching.current?.abort(),
    stopWork: (id) => { for (const work of [chats, drafts]) for (const [of, w] of work.current) if (!id || of === id) w.abort.abort(); },
    search: async (query, reason) => {
      const group = newGroup(query, reason);
      patch((d) => ({ groups: [group, ...d.groups], topic: d.topic || query, name: d.name || query }));
      await runGroup(group, 0, query);
    },
    more: async (id) => {
      const g = live.current.groups.find((g) => g.id === id);
      // Pages are fixed size, but unusable entries are dropped, so round the count up to a full page.
      if (g) await runGroup(g, Math.ceil(g.videos.length / PAGE) * PAGE);
    },
    refine: (change) => {
      patch((d) => ({ filters: { ...d.filters, ...change }, groups: d.groups.map((g) => (g.list ? g : { ...g, videos: [], status: 'loading', exhausted: false })) }));
      for (const g of live.current.groups) if (!g.list) void runGroup(g, 0);
    },
    addList: async (link) => {
      const s = session.current;
      const { title, videos, total } = await backend.list(link);
      if (session.current !== s) return;
      const reason = total && total > videos.length ? `The first ${videos.length} of ${total.toLocaleString('en')} videos` : count(videos.length, 'video');
      patch((d) => ({ groups: [{ ...newGroup(title, reason), videos, status: 'ready', exhausted: true, list: true }, ...d.groups], topic: d.topic || title, name: d.name || title }));
    },
    add: (...videos) => select(videos),
    remove: (id) => {
      patch((d) => ({ selected: d.selected.filter((v) => v.id !== id) }));
      persist();
    },
    retryTranscript: (id) => void loadTranscript(id),
    rename: async (name) => {
      patch({ name });
      await saving.current;
      if (live.current.projectId) await backend.updateProject(live.current.projectId, { name });
    },
    loadQuestions,
    ask,
    stopAnswer: () => chats.current.get(live.current.projectId ?? '')?.abort.abort(),
    clearChat: async () => {
      const id = live.current.projectId;
      const deleted = id && await backend.clearMessages(id);
      patch({ messages: [], chatError: null });
      if (deleted) undoDelete('Chat cleared', deleted, async () => {
        const messages = await backend.messages(id);
        if (live.current.projectId === id) patch({ messages });
      });
    },
    write,
    stopWriting: () => drafts.current.get(live.current.projectId ?? '')?.abort.abort(),
    context,
  }), [data, start, open, begin, patch, runGroup, select, persist, loadTranscript, loadQuestions, ask, write, context]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
