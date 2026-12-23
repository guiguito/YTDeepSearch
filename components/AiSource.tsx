'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { CircleCheck, Copy, Loader2, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { CLIS, TOOLS, toolOf, usable } from '@/lib/providers';
import { cn } from '@/lib/utils';
import type { CliStatus, CliTool, Settings } from '@/types';
import { Brand } from './Brand';
import { copied } from './ExportMenu';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { External, Field, Notice } from './ui/misc';

const WINDOWS = typeof navigator !== 'undefined' && /Windows/.test(navigator.userAgent);

function Command({ step, text }: { step: string; text: string }) {
  return (
    <li>
      <p>{step}</p>
      <div className="mt-1 flex items-center gap-2 rounded-md bg-muted py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap">{text}</code>
        <Button type="button" size="sm" variant="ghost" aria-label={`Copy: ${text}`} onClick={() => copied(navigator.clipboard.writeText(text))}><Copy />Copy</Button>
      </div>
    </li>
  );
}

/** Where AI runs: OpenRouter with a key, or a command-line tool already on this computer. */
export function AiSource({ children }: { children?: ReactNode }) {
  const { settings, save, key, refreshCli } = useApp();
  const [all, setAll] = useState<CliStatus[] | null>(null);
  const [checking, setChecking] = useState(false);
  const tool = toolOf(settings);
  const look = useCallback(async () => {
    setChecking(true);
    await backend.cliStatus().then(setAll, () => setAll([]));
    await refreshCli();
    setChecking(false);
  }, [refreshCli]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- asks the tools; the state is set once they answer
    void look();
    // Back from the terminal.
    const again = () => void look();
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [look]);

  const pick = async (provider: Settings['provider']) => {
    try {
      await save({ provider });
    } catch (e) {
      toast.error('Not saved', { description: errorMessage(e) });
    }
  };
  const status = (t: CliTool) => {
    const s = all?.find((x) => x.tool === t);
    if (!s) return checking ? 'Looking for it' : 'Not found';
    return !s.found ? 'Not installed' : s.signedIn === false ? 'Not signed in' : s.signedIn ? 'Ready' : 'Installed';
  };
  const row = (value: NonNullable<Settings['provider']>, name: string, logo: string, what: string, state: string, ok: boolean) => {
    const on = (tool ?? 'openrouter') === value;
    return (
      <label key={value} className={cn('flex cursor-pointer items-center gap-3 px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring', on ? 'bg-accent' : 'hover:bg-surface')}>
        <input type="radio" name="provider" className="size-4 shrink-0 accent-primary" checked={on} onChange={() => void pick(value)} />
        <Brand src={logo} />
        <span className="min-w-0 flex-1"><span className="block font-medium">{name}</span><span className="block text-xs text-muted-foreground">{what}</span></span>
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">{ok && <CircleCheck className="size-3.5 text-good" aria-hidden />}{state}</span>
      </label>
    );
  };

  const mine = tool && all?.find((s) => s.tool === tool);
  const cli = tool && CLIS[tool];
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Where AI runs" className="divide-y overflow-hidden rounded-lg border">
        {row('openrouter', 'OpenRouter', '/brands/openrouter.svg', 'With your own key. You pay for what you use.', key.present ? 'Ready' : 'Needs a key', key.present)}
        {TOOLS.map((t) => row(t, CLIS[t].name, CLIS[t].logo, `Uses your ${CLIS[t].plan}. No key needed.`, status(t), !!all?.some((s) => s.tool === t && usable(s))))}
      </div>
      {!cli ? children : (
        <>
          {mine && !usable(mine) && (
            <section aria-label={`Set up ${cli.name}`} className="rounded-lg border p-4">
              <h3 className="flex items-center gap-1.5 text-sm"><TriangleAlert className="size-4 text-warning" aria-hidden />{mine.found ? `Sign in to ${cli.name}` : `Install ${cli.name}, then sign in`}</h3>
              <ol className="mt-3 space-y-3">
                {!mine.found && <Command step="Install it, in a terminal:" text={WINDOWS ? cli.install.windows : cli.install.unix} />}
                <Command step={mine.found ? 'In a terminal:' : 'Then sign in with your account:'} text={cli.signIn} />
              </ol>
              <Button size="sm" variant="outline" className="mt-4" disabled={checking} onClick={() => void look()}>{checking && <Loader2 className="animate-spin" />}Check again</Button>
            </section>
          )}
          <Field label={`Model for ${cli.name}`} htmlFor="cli-model" hint={`Leave empty for ${cli.usual}.`}>
            <Input
              key={tool} id="cli-model" className="w-64" list="cli-models" autoComplete="off" spellCheck={false} maxLength={100} placeholder={tool === 'claude' ? cli.usual : 'Default'} defaultValue={settings.cliModels?.[tool] ?? ''}
              onBlur={(e) => void save({ cliModels: { ...settings.cliModels, [tool]: e.target.value.trim() } }).catch((x) => toast.error('Not saved', { description: errorMessage(x) }))}
            />
            <datalist id="cli-models">{cli.models.map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
          {cli.caution && <Notice>{cli.caution}</Notice>}
          <p className="text-xs text-muted-foreground">
            The app runs {cli.name} on this computer, with your account and at your own risk. Check that <External href={cli.terms} className="text-primary underline underline-offset-2">{cli.company}’s terms</External> allow it for your plan. Its own tools are switched off, so it only reads what the app gives it. It shares its limits with your other work in {cli.name}, and illustrations still need an OpenRouter key.
          </p>
        </>
      )}
    </div>
  );
}
