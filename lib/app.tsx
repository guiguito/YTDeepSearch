'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CliStatus, KeyStatus, Model, Settings } from '@/types';
import { backend, errorMessage } from './backend';
import { toast } from 'sonner';
import { OUTSIDE } from './useLoad';
import { loadWatched } from './watched';
import { DEFAULT_IMAGE_MODEL, DEFAULT_TEXT_MODEL } from './models';
import { CLIS, toolOf, usable } from './providers';

interface AppState {
  ready: boolean;
  /** Set when local data could not be opened. */
  fatal: string | null;
  settings: Settings;
  save: (patch: Partial<Settings>) => Promise<void>;
  key: KeyStatus;
  refreshKey: () => Promise<void>;
  /** Text can be written: there is a key, or the chosen tool is ready. Illustrations always need the key. */
  ai: boolean;
  /** What to tell the user when it can't. */
  aiNeeds: string;
  /** The tool that writes, when it is not OpenRouter. Its work counts in the user's plan, not in dollars. */
  tool: string | null;
  refreshCli: () => Promise<void>;
  models: Model[];
  modelsError: string | null;
  loadModels: (refresh?: boolean) => Promise<void>;
  textModelId: string;
  imageModelId: string;
  textModel?: Model;
  imageModel?: Model;
  /** Spent since the first of this month, in USD. */
  monthCost: number;
  refreshCost: () => Promise<void>;
  reload: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp needs AppProvider');
  return c;
};

export const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
};

function applyTheme(theme: Settings['theme'] = 'system') {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  // Read by the inline script in layout.tsx, so the next launch starts in the right colours.
  localStorage.setItem('theme', theme);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>({});
  const [key, setKey] = useState<KeyStatus>({ present: false, hint: null });
  const [cli, setCli] = useState<CliStatus | null>(null);
  const [models, setModels] = useState<Model[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [monthCost, setMonthCost] = useState(0);

  const refreshKey = useCallback(async () => setKey(await backend.keyStatus()), []);
  const refreshCost = useCallback(async () => setMonthCost((await backend.usageSummary({ from: monthStart() })).cost), []);
  const loadModels = useCallback(async (refresh = false) => {
    try {
      setModels(await backend.models(refresh));
      setModelsError(null);
    } catch (e) {
      setModelsError(errorMessage(e));
    }
  }, []);
  const reload = useCallback(async () => {
    try {
      const s = await backend.settings();
      setSettings(s);
      await Promise.all([refreshKey(), refreshCost(), loadWatched()]);
    } catch (e) {
      setFatal(errorMessage(e));
    }
    setReady(true);
  }, [refreshKey, refreshCost]);

  useEffect(() => {
    // Loading saved state from the Rust core is exactly the external sync effects are for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
    void loadModels();
  }, [reload, loadModels]);

  useEffect(() => {
    if (!ready) return;
    applyTheme(settings.theme);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const follow = () => applyTheme(settings.theme);
    mq.addEventListener('change', follow);
    return () => mq.removeEventListener('change', follow);
  }, [ready, settings.theme]);

  // An assistant writes from its own process, so the app has to look.
  const assisted = ready && !!settings.assistants;
  useEffect(() => {
    if (!assisted) return;
    let last: number | null = null;
    const look = () => {
      if (document.hidden) return;
      backend.outsideChanges().then((n) => {
        // The first look counts as news: something may have happened since the lists were read.
        if (n !== last) window.dispatchEvent(new Event(OUTSIDE));
        last = n;
      }, () => {});
    };
    look();
    const timer = setInterval(look, 2000);
    return () => clearInterval(timer);
  }, [assisted]);

  // A search that failed may be waiting for a download. Without a word, it would look stuck.
  useEffect(() => backend.onReaderUpdate((waiting) => {
    if (waiting) toast.loading('Getting the latest YouTube reader, then trying again', { id: 'reader', duration: Infinity });
    else toast.dismiss('reader');
  }), []);

  // Until it has answered, the tool is taken to be ready: it was when it was chosen.
  const chosen = toolOf(settings);
  const refreshCli = useCallback(async () => setCli(chosen ? (await backend.cliStatus(chosen).catch(() => []))[0] ?? null : null), [chosen]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- asks another program; the state is set once it answers
    void refreshCli();
  }, [refreshCli]);

  // A ref, so two saves in a row (leaving one field for another) both survive.
  const latest = useRef(settings);
  useEffect(() => { latest.current = settings; }, [settings]);
  const save = useCallback(async (patch: Partial<Settings>) => {
    const before = latest.current;
    latest.current = { ...before, ...patch };
    try {
      await backend.saveSettings(latest.current);
    } catch (e) {
      latest.current = before;
      throw e;
    }
    setSettings(latest.current);
  }, []);

  const value = useMemo<AppState>(() => {
    const tool = chosen && CLIS[chosen].name;
    const own = chosen && (settings.cliModels?.[chosen] || (chosen === 'claude' ? 'sonnet' : ''));
    const textModelId = own ?? (settings.textModel || DEFAULT_TEXT_MODEL);
    // Nothing to pay here. The context is what the smallest of these models reads.
    const cliModel: Model | null = tool === null ? null : { id: textModelId, name: own ? `${tool} (${own})` : tool, description: '', kind: 'text', created: 0, context: 200_000, promptPrice: 0, completionPrice: 0, aspectRatios: [] };
    const imageModelId = settings.imageModel || DEFAULT_IMAGE_MODEL;
    return {
      ready, fatal, settings, save, key, refreshKey, refreshCli, tool, models, modelsError, loadModels, monthCost, refreshCost, reload,
      textModelId, imageModelId,
      ai: tool ? !cli || cli.tool !== chosen || usable(cli) : key.present,
      aiNeeds: tool ? `${tool} is not ready. See Settings, under AI.` : 'Needs an OpenRouter key, or a tool like Claude Code. See Settings.',
      textModel: cliModel ?? models.find((m) => m.id === textModelId && m.kind === 'text'),
      imageModel: models.find((m) => m.id === imageModelId && m.kind === 'image'),
    };
  }, [ready, fatal, settings, save, key, refreshKey, refreshCli, cli, chosen, models, modelsError, loadModels, monthCost, refreshCost, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
