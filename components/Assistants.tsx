'use client';

import { useEffect, useState } from 'react';
import { CircleCheck, Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '@/lib/app';
import { claudeCommand, configuration, did } from '@/lib/assistants';
import { backend, errorMessage } from '@/lib/backend';
import { ago } from '@/lib/format';
import { useLoad } from '@/lib/useLoad';
import type { Connection, Settings } from '@/types';
import { Brand } from './Brand';
import { copied } from './ExportMenu';
import { Button } from './ui/button';
import { Check, Notice } from './ui/misc';

function Snippet({ title, hint, text }: { title: string; hint: string; text: string }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm">{title}</h3>
        <Button size="sm" variant="outline" aria-label={`Copy for ${title}`} onClick={() => copied(navigator.clipboard.writeText(text))}><Copy />Copy</Button>
      </div>
      <pre className="mt-2 overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs leading-5">{text}</pre>
      <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

const CLIENTS = {
  'claude-code': { name: 'Claude Code', logo: '/brands/claude-code.svg', next: 'Added. It works in Claude Code sessions you start from now on.' },
  'claude-desktop': { name: 'Claude Desktop', logo: '/brands/claude.svg', next: 'Added. Quit Claude completely, then open it again. Closing its window is not enough.' },
};
const status = ({ client, found, setup, seen }: Connection) =>
  setup === 'added' ? (seen ? `Connected, last seen ${ago(seen)}` : CLIENTS[client].next)
    : !found ? 'Not found on this computer' : setup === 'other' ? 'Set up for another copy of this app' : 'Not connected';

function Connections({ lasting }: { lasting: boolean }) {
  const { data, error, reload } = useLoad(() => backend.connections(), [], true);
  const [busy, setBusy] = useState<Connection['client'] | null>(null);
  // Something may have changed over in Claude.
  useEffect(() => {
    const again = () => void reload();
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [reload]);
  const set = async (client: Connection['client'], on: boolean) => {
    setBusy(client);
    try {
      await backend.connect(client, on);
    } catch (e) {
      toast.error(on ? `${CLIENTS[client].name} was not connected` : `${CLIENTS[client].name} was not disconnected`, { description: errorMessage(e) });
    }
    await reload();
    setBusy(null);
  };
  if (error) return <Notice tone="error">{error}</Notice>;
  return (
    <ul aria-label="Assistants on this computer" className="divide-y border-y">
      {data?.map((c) => {
        const { name, logo } = CLIENTS[c.client];
        const added = c.setup === 'added';
        return (
          <li key={c.client} className="flex items-center gap-3 py-3">
            <Brand src={logo} />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm">{name}</h3>
              <p role="status" className="flex items-start gap-1.5 text-xs text-muted-foreground">{added && c.seen && <CircleCheck className="mt-px size-3.5 shrink-0 text-primary" aria-hidden />}{status(c)}</p>
            </div>
            {(c.found || added) && (
              <Button size="sm" variant={added ? 'ghost' : 'outline'} aria-label={`${added ? 'Disconnect' : 'Connect'} ${name}`} disabled={!!busy || (!added && !lasting)} onClick={() => void set(c.client, !added)}>
                {busy === c.client && <Loader2 className="animate-spin" />}{added ? 'Disconnect' : 'Connect'}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Whether Claude and others may use the library, how to connect them, and what they did. */
export function Assistants({ onChange }: { onChange: (patch: Partial<Settings>) => void }) {
  const { settings } = useApp();
  const on = !!settings.assistants;
  const launch = useLoad(() => backend.assistantLaunch(), []);
  const log = useLoad(() => backend.assistantLog(8), [on], true);
  return (
    <>
      <Check checked={on} onChange={(assistants) => onChange({ assistants })} label="Let AI assistants read your library" hint="They can search and read your transcripts, projects, documents and highlights. What they read goes to the company behind the assistant, such as Anthropic for Claude." />
      {on && (
        <>
          <Check checked={!!settings.assistantsAdd} onChange={(assistantsAdd) => onChange({ assistantsAdd })} label="Also let them find and add videos" hint="They can search YouTube, add videos, create projects and save new documents. They can never change or delete what you have, see your OpenRouter key, or spend your credit." />
          {launch.error && <Notice tone="error">{launch.error}</Notice>}
          {launch.data && !launch.data.lasting && <Notice>Move the app to your Applications folder and open it from there first. The address below stops working otherwise.</Notice>}
          {launch.data && (
            <>
              <Connections lasting={launch.data.lasting} />
              <p className="text-xs text-muted-foreground">Then ask something like “What do my saved videos say about this?” It works even while this app is closed.</p>
              <details>
                <summary className="cursor-pointer text-sm font-medium">Set up by hand, or in another assistant</summary>
                <div className="mt-4 space-y-5">
                  <Snippet title="Claude Code" text={claudeCommand(launch.data.command)} hint="Run this once in a terminal. It works in every project." />
                  <Snippet title="Claude Desktop and others" text={configuration(launch.data.command)} hint="In Claude, open Settings, Developer, Edit Config, add this to the file, then restart Claude. Other assistants that accept MCP servers take the same details." />
                </div>
              </details>
            </>
          )}
        </>
      )}
      {!!log.data?.length && (
        <div>
          <h3 className="text-sm">What assistants did last</h3>
          <ul aria-label="What assistants did last" className="mt-1 divide-y text-xs">
            {log.data.map((a, i) => (
              <li key={`${a.at}${i}`} className="flex gap-3 py-2">
                <span className="min-w-0 flex-1 break-words"><span className="font-medium">{a.client}</span> <span className="text-muted-foreground">{did(a)}</span></span>
                <span className="shrink-0 text-muted-foreground">{ago(a.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
