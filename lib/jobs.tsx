'use client';

// Long work that belongs to no project screen: it keeps running while the user looks at something else.
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { Content, Follow, Highlight, NewContent, Source, SpeechProgress, TextResult, Transcript, Video } from '@/types';
import { BRIEF_VIDEOS, writeBrief } from './ai/brief';
import type { ContentType } from './ai/contentTypes';
import { convertRequest } from './ai/edit';
import { runResearch, type Progress } from './ai/research';
import { readScreen, type ScreenProgress } from './ai/screen';
import { findPassages, libraryRequest, videosOf } from './ai/retrieve';
import { fromHighlights } from './ai/highlights';
import { useApp } from './app';
import { backend, errorCode, errorMessage, type TextOptions } from './backend';
import { useCheck } from './checks';
import { onlyCited, toSources } from './citations';
import { changesHref, deliver, docHref } from './documents';
import { OUTSIDE, TRANSCRIPT } from './useLoad';
import { firstHeading } from './export';
import { count } from './format';

export type Kind = 'answer' | 'brief' | 'highlights' | 'convert';
/** The page each kind is started from. */
const PAGE: Record<Kind | 'research', string> = { answer: '/ask', brief: '/following', highlights: '/highlights', research: '/research', convert: '/documents' };
const NAME: Record<Kind | 'research', string> = { answer: 'answer', brief: 'brief', highlights: 'document', research: 'research report', convert: 'document' };

const CHECK_EVERY = 6 * 3600_000;
const LOOK_EVERY = 3600_000;

/** `deeper`: the report it takes further. */
export type Research = Progress & { running: boolean; error?: string; deeper?: Content };
export interface Deeper { doc: Content; wish: string }

interface Jobs {
  writing: Partial<Record<Kind, { label: string; text: string; sources: Source[]; /** The document it is made from. */ from?: string }>>;
  failed: Partial<Record<Kind, string>>;
  stop: (kind: Kind) => void;
  askLibrary: (question: string) => Promise<void>;
  brief: (videos: Video[]) => Promise<void>;
  writeHighlights: (highlights: Highlight[], type: ContentType, instructions: string) => Promise<void>;

  /** The same content in another format, as a new document. */
  convert: (doc: Content, type: ContentType) => Promise<void>;

  research: Research | null;
  startResearch: (question: string, limit: number, atMost?: number, deeper?: Deeper) => Promise<void>;
  /** Writes the report from what was read so far. */
  finishResearch: () => void;
  cancelResearch: () => void;
  clearResearch: () => void;

  follows: Follow[] | null;
  followsError: string | null;
  checking: boolean;
  reloadFollows: () => Promise<void>;
  checkFollows: () => Promise<void>;

  /** Videos being transcribed on this computer. Null while waiting for another one. */
  speech: Record<string, SpeechProgress | null | undefined>;
  transcribe: (videoId: string) => Promise<Transcript | null>;
  stopSpeech: (videoId: string) => void;

  /** Videos whose picture is being read, one after the other. Null while waiting. */
  screens: Record<string, ScreenProgress | null | undefined>;
  watchScreens: (videos: Video[]) => Promise<void>;
  stopScreen: (videoId: string) => void;
}

const Ctx = createContext<Jobs | null>(null);
export const useJobs = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useJobs needs JobsProvider');
  return c;
};

type Work = (o: TextOptions, setSources: (s: Source[]) => void) => Promise<{ result: TextResult; content: NewContent; saved?: () => Promise<void> } | null>;

export function JobsProvider({ children }: { children: ReactNode }) {
  const { ready, settings, ai, tool, textModel, refreshCost } = useApp();
  const { auto: check } = useCheck();
  const router = useRouter();
  const path = useRef('/');
  const pathname = usePathname();
  useEffect(() => { path.current = pathname; }, [pathname]);

  const [writing, setWriting] = useState<Jobs['writing']>({});
  const [failed, setFailed] = useState<Jobs['failed']>({});
  const [research, setResearch] = useState<Research | null>(null);
  const [follows, setFollows] = useState<Follow[] | null>(null);
  const [followsError, setFollowsError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [speech, setSpeech] = useState<Jobs['speech']>({});
  const [screens, setScreens] = useState<Jobs['screens']>({});
  const aborts = useRef(new Map<string, AbortController>());

  const show = useCallback((kind: Kind | 'research', doc: Content, from?: string) => {
    const waiting = from ? new URLSearchParams(location.search).get('doc') === from : path.current.startsWith(PAGE[kind]);
    deliver(`Your ${NAME[kind]} is ready`, doc, () => router.push(docHref(doc)), waiting);
  }, [router]);

  const write = useCallback(async (kind: Kind, label: string, work: Work, from?: string) => {
    if (aborts.current.has(kind)) return;
    const abort = new AbortController();
    aborts.current.set(kind, abort);
    setFailed((f) => ({ ...f, [kind]: undefined }));
    setWriting((w) => ({ ...w, [kind]: { label, text: '', sources: [], from } }));
    const change = (patch: { text: string } | { sources: Source[] }) => setWriting((w) => (w[kind] ? { ...w, [kind]: { ...w[kind], ...patch } } : w));
    try {
      const done = await work({ signal: abort.signal, onText: (text) => change({ text }) }, (sources) => change({ sources }));
      if (done?.result.text.trim()) {
        const cited = onlyCited(done.content.content, done.content.sources);
        const doc = await backend.createContent({ ...done.content, content: cited.text, sources: cited.sources });
        if (!done.result.cancelled) check(doc.content, doc.sources, doc.projectId);
        await done.saved?.();
        if (done.result.truncated) toast.warning('This hit the model’s length limit and may end early.');
        show(kind, doc, from);
      }
    } catch (e) {
      const message = errorMessage(e);
      setFailed((f) => ({ ...f, [kind]: message }));
      const title = `Your ${NAME[kind]} was not written`;
      if (from || !path.current.startsWith(PAGE[kind])) toast.error(title, { description: message });
      backend.notify(title, message, () => router.push(PAGE[kind]));
    } finally {
      aborts.current.delete(kind);
      setWriting((w) => ({ ...w, [kind]: undefined }));
      void refreshCost();
    }
  }, [check, refreshCost, router, show]);

  const askLibrary = useCallback((question: string) => write('answer', question, async (o, setSources) => {
    const hits = await findPassages(question, { maxChars: 60_000, signal: o.signal });
    if (o.signal?.aborted) return null;
    if (!hits.length) throw new Error('No saved transcript mentions this. Add videos on it to a project first, or try other words.');
    const videos = videosOf(hits);
    setSources(toSources(videos));
    const result = await backend.generate(libraryRequest(question, videos, hits, settings), o);
    return { result, content: { projectId: null, typeId: 'library-answer', title: question.slice(0, 200), topic: question, content: result.text, sources: toSources(videos) } };
  }), [settings, write]);

  const reloadFollows = useCallback(async () => {
    try {
      setFollows(await backend.follows());
      setFollowsError(null);
    } catch (e) {
      setFollowsError(errorMessage(e));
    }
  }, []);

  const brief = useCallback((videos: Video[]) => write('brief', count(Math.min(videos.length, BRIEF_VIDEOS), 'new video'), async (o, setSources) => {
    const r = await writeBrief(videos, { settings, modelContext: textModel?.context ?? 0, setSources, ...o });
    if (!r) return null;
    const title = firstHeading(r.text) || 'What is new';
    return {
      result: r,
      content: { projectId: null, typeId: 'brief', title, topic: title, content: r.text, sources: r.sources },
      saved: async () => { await backend.followSeen(r.covered); await reloadFollows(); },
    };
  }), [reloadFollows, settings, textModel, write]);

  const writeHighlights = useCallback((highlights: Highlight[], type: ContentType, instructions: string) => write('highlights', type.name, async (o, setSources) => {
    const { request, videos, topic } = await fromHighlights(highlights, type, instructions, { settings, modelContext: textModel?.context ?? 0 });
    if (o.signal?.aborted) return null;
    setSources(toSources(videos));
    const result = await backend.generate(request, o);
    return { result, content: { projectId: null, typeId: type.id, title: firstHeading(result.text) || `${type.name}: ${topic}`, topic, content: result.text, sources: toSources(videos) } };
  }), [settings, textModel, write]);

  const convert = useCallback((doc: Content, type: ContentType) => write('convert', type.name, async (o, setSources) => {
    setSources(doc.sources);
    const result = await backend.generate(convertRequest(doc, type, settings), o);
    return { result, content: { projectId: doc.projectId, typeId: type.id, title: firstHeading(result.text) || `${type.name}: ${doc.title}`.slice(0, 200), topic: doc.topic, content: result.text, sources: doc.sources } };
  }, doc.id), [settings, write]);

  const enough = useRef<AbortController | null>(null);
  const startResearch = useCallback(async (question: string, limit: number, atMost?: number, deeper?: Deeper) => {
    if (aborts.current.has('research')) return;
    const abort = new AbortController();
    aborts.current.set('research', abort);
    enough.current = new AbortController();
    const start: Research = { question, limit, atMost, deeper: deeper?.doc, spent: 0, stage: 'searching', steps: [], videos: [], text: '', running: true };
    setResearch(start);
    backend.allowNotifications();
    let projectId: string | null = null;
    let kept = !!deeper;
    try {
      const priced = textModel && (tool || textModel.promptPrice > 0 || textModel.completionPrice > 0 || textModel.id.endsWith(':free'));
      if (!priced) throw new Error('The price of your model is unknown, so a budget can’t be kept. Check your connection, or pick another model in Settings.');
      projectId = deeper ? deeper.doc.projectId : (await backend.createProject(question.slice(0, 200), question, [])).id;
      const project = deeper && (await backend.projects()).find((p) => p.id === projectId);
      const previous = deeper && { text: deeper.doc.content, sources: deeper.doc.sources, wish: deeper.wish, known: [...deeper.doc.sources.map((s) => s.videoId), ...(project?.videos ?? []).map((v) => v.id)] };
      const r = await runResearch({
        question, limit, atMost, previous, price: textModel, modelContext: textModel.context, settings, projectId,
        signal: abort.signal, enough: enough.current.signal, onProgress: (p) => setResearch({ ...p, deeper: deeper?.doc, running: true }),
      });
      if (!r) {
        setResearch(null);
        if (deeper && path.current.startsWith(PAGE.research)) router.push(docHref(deeper.doc));
        return;
      }
      if (deeper) {
        const cited = onlyCited(r.text, r.sources, deeper.doc.sources.length);
        const note = `Went deeper${deeper.wish && `: ${deeper.wish}`}`;
        // ponytail: edits made to the report meanwhile stay in its history, but are not worked into this version.
        const doc = await backend.saveContent(deeper.doc.id, cited.text, note.length > 60 ? `${note.slice(0, 57)}…` : note, cited.sources);
        if (project) await backend.updateProject(project.id, { videos: [...project.videos, ...r.videos] });
        // The project may be open, with its videos as they were.
        window.dispatchEvent(new Event(OUTSIDE));
        if (r.truncated) toast.warning('The report hit the model’s length limit and may end early. The version before is in its history.');
        setResearch(null);
        deliver('Your report went deeper', doc, () => router.push(changesHref(doc)), path.current.startsWith(PAGE.research));
        return;
      }
      await backend.updateProject(projectId!, { videos: r.videos });
      const cited = onlyCited(r.text, r.sources);
      const doc = await backend.createContent({ projectId, typeId: 'deep-research', title: firstHeading(r.text) || question.slice(0, 200), topic: question, content: cited.text, sources: cited.sources });
      kept = true;
      if (r.truncated) toast.warning('The report hit the model’s length limit and may end early.');
      setResearch(null);
      show('research', doc);
    } catch (e) {
      const error = errorMessage(e);
      setResearch((p) => ({ ...(p ?? start), running: false, error }));
      if (!path.current.startsWith(PAGE.research)) toast.error('Your research stopped', { description: error });
      backend.notify('Your research stopped', error, () => router.push(PAGE.research));
    } finally {
      aborts.current.delete('research');
      // Nothing came of it. What it cost stays in Usage.
      if (projectId && !kept) await backend.deleteProject(projectId, true).catch(() => {});
      void refreshCost();
    }
  }, [refreshCost, router, settings, show, textModel, tool]);

  const checkingNow = useRef(false);
  const checkFollows = useCallback(async (all = true) => {
    if (checkingNow.current) return;
    checkingNow.current = true;
    try {
      const known = await backend.follows();
      setFollows(known);
      const due = known.filter((f) => all || Date.now() - (f.checkedAt ?? 0) > CHECK_EVERY);
      if (due.length) {
        setChecking(true);
        let news = 0;
        // One at a time: YouTube limits how fast it can be asked. A failure is kept with the follow and shown there.
        for (const f of due) news += await backend.checkFollow(f.id).catch(() => 0);
        if (news && settings.autoBrief && ai) {
          const fresh = newVideos(await backend.follows());
          if (fresh.length) void brief(fresh);
        }
      }
    } catch (e) {
      setFollowsError(errorMessage(e));
    }
    checkingNow.current = false;
    setChecking(false);
    await reloadFollows();
  }, [brief, ai, reloadFollows, settings.autoBrief]);

  // The timer outlives every render, so it calls the latest version.
  const latest = useRef(checkFollows);
  useEffect(() => { latest.current = checkFollows; }, [checkFollows]);
  const active = ready && !!settings.setupDone;
  useEffect(() => {
    if (!active) return;
    void latest.current(false);
    const timer = setInterval(() => void latest.current(false), LOOK_EVERY);
    return () => clearInterval(timer);
  }, [active]);

  const transcribe = useCallback(async (videoId: string) => {
    const name = `speech:${videoId}`;
    if (aborts.current.has(name)) return null;
    const abort = new AbortController();
    aborts.current.set(name, abort);
    setSpeech((s) => ({ ...s, [videoId]: null }));
    backend.allowNotifications();
    try {
      const t = await backend.transcribe(videoId, (p) => setSpeech((s) => ({ ...s, [videoId]: p })), abort.signal);
      backend.notify('Your transcript is ready', t.video?.title ?? '');
      return t;
    } catch (e) {
      if (errorCode(e) !== 'stopped') toast.error('The video was not transcribed', { description: errorMessage(e) });
      return null;
    } finally {
      aborts.current.delete(name);
      setSpeech((s) => ({ ...s, [videoId]: undefined }));
    }
  }, []);

  const lastScreen = useRef(Promise.resolve());
  const watchScreens = useCallback(async (videos: Video[]) => {
    const fresh = videos.filter((v) => !aborts.current.has(`screen:${v.id}`));
    if (!fresh.length) return;
    backend.allowNotifications();
    const all = fresh.map((video) => {
      const name = `screen:${video.id}`;
      const abort = new AbortController();
      aborts.current.set(name, abort);
      const tell = (p: ScreenProgress | null | undefined) => setScreens((s) => ({ ...s, [video.id]: p }));
      tell(null);
      const run = async () => {
        try {
          if (abort.signal.aborted) return 0;
          // None without captions, which is when the picture matters most.
          const t = await backend.transcript(video.id).catch((e) => { if (errorCode(e) === 'no_captions') return null; throw e; });
          const { found, missed } = await readScreen(video, t, abort.signal, tell);
          if (missed) toast.warning(`${count(missed, 'picture')} of “${video.title}” could not be read`);
          else if (!found) toast.info('Nothing on screen adds to what is said', { description: video.title });
          return found;
        } catch (e) {
          if (!abort.signal.aborted) toast.error('The screen was not read', { description: `${video.title}: ${errorMessage(e)}` });
          return 0;
        } finally {
          aborts.current.delete(name);
          tell(undefined);
          window.dispatchEvent(new CustomEvent(TRANSCRIPT, { detail: video.id }));
          void refreshCost();
        }
      };
      const turn = lastScreen.current.then(run);
      lastScreen.current = turn.then(() => {});
      return turn;
    });
    const found = (await Promise.all(all)).reduce((n, x) => n + x, 0);
    if (found) backend.notify('What’s on screen is read', fresh.length === 1 ? fresh[0].title : count(fresh.length, 'video'));
  }, [refreshCost]);

  const value = useMemo<Jobs>(() => ({
    writing, failed, stop: (kind) => aborts.current.get(kind)?.abort(), askLibrary, brief, writeHighlights, convert,
    research, startResearch,
    finishResearch: () => enough.current?.abort(),
    cancelResearch: () => aborts.current.get('research')?.abort(),
    clearResearch: () => setResearch(null),
    follows, followsError, checking, reloadFollows, checkFollows: () => checkFollows(),
    speech, transcribe, stopSpeech: (id) => aborts.current.get(`speech:${id}`)?.abort(),
    screens, watchScreens, stopScreen: (id) => aborts.current.get(`screen:${id}`)?.abort(),
  }), [writing, failed, askLibrary, brief, writeHighlights, convert, research, startResearch, follows, followsError, checking, reloadFollows, checkFollows, speech, transcribe, screens, watchScreens]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Unseen videos of everything followed, newest first. One video can be news for two follows. */
export const newVideos = (follows: Follow[]): Video[] =>
  [...new Map(follows.flatMap((f) => f.videos.filter((v) => v.isNew).map((v) => [v.id, v] as const))).values()].sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
