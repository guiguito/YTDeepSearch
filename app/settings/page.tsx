'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Settings as Values } from '@/types';
import { AiSource } from '@/components/AiSource';
import { Assistants } from '@/components/Assistants';
import { KeyForm } from '@/components/KeyForm';
import { ModelPicker } from '@/components/ModelPicker';
import { AutomaticBackups, RecentlyDeleted } from '@/components/Safety';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Check, Field, Page, Select } from '@/components/ui/misc';
import { Textarea } from '@/components/ui/textarea';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { usd } from '@/lib/format';
import { useJobs } from '@/lib/jobs';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-6 border-t py-8 md:grid-cols-[15rem_minmax(0,1fr)]">
      <div><h2 className="text-base">{title}</h2><p className="mt-1 text-muted-foreground">{description}</p></div>
      <div className="max-w-xl space-y-5">{children}</div>
    </section>
  );
}

export default function Settings() {
  const { settings, save, tool, key, refreshKey, reload } = useApp();
  const ws = useWorkspace();
  const { reloadFollows } = useJobs();
  const router = useRouter();
  const [replacing, setReplacing] = useState(false);
  const [confirm, setConfirm] = useState<'key' | 'restore' | null>(null);
  /** An automatic backup to restore, or none to choose a file. */
  const [backup, setBackup] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const info = useLoad(() => (key.present ? backend.keyInfo() : Promise.resolve(null)), [key.present, key.hint]);
  const version = useLoad(() => backend.ytdlpVersion(), []);
  const notes = useLoad(() => backend.notesDir(), []);
  const app = useLoad(() => backend.appVersion(), []);

  const change = async (patch: Partial<Values>) => {
    try {
      await save(patch);
    } catch (e) {
      toast.error('Not saved', { description: errorMessage(e) });
    }
  };
  const run = async (work: () => Promise<string | false>, failed: string) => {
    try {
      const done = await work();
      if (done) toast.success(done);
    } catch (e) {
      toast.error(failed, { description: errorMessage(e) });
    }
  };
  return (
    <Page title="Settings">
      <Section title="AI" description="What answers your questions and writes your documents.">
        <AiSource />
        {tool && <h3 className="border-t pt-5 text-sm">OpenRouter, for illustrations</h3>}
        {key.present && !replacing ? (
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <p className="font-medium">Key saved{key.hint && `, ending in ${key.hint}`}</p>
              <p className="text-xs text-muted-foreground">
                {info.error ?? (info.data ? `${usd(info.data.usage ?? 0)} used with this key${info.data.limitRemaining !== null ? `, ${usd(info.data.limitRemaining)} left on its limit` : ''}` : 'Checking with OpenRouter')}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setReplacing(true)}>Replace</Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirm('key')}>Remove</Button>
          </div>
        ) : (
          <>
            <KeyForm onSaved={() => { setReplacing(false); toast.success('Key saved'); }} />
            {replacing && <Button variant="ghost" size="sm" onClick={() => setReplacing(false)}>Keep the current key</Button>}
          </>
        )}
        {!tool && <ModelPicker kind="text" label="Model for reading and writing" />}
        <ModelPicker kind="image" label="Model for illustrations" />
        <Check checked={settings.checkCitations !== false} onChange={(on) => void change({ checkCitations: on })} label="Check citations" hint="After each answer or document, compares every citation with its transcript and marks the weak ones. Usually costs less than the answer itself." />
        <Field label="Monthly budget in US dollars" htmlFor="budget" hint="You get a warning in the sidebar when it is reached. Nothing is blocked. Leave empty for none.">
          <Input id="budget" type="number" min="0" step="0.5" inputMode="decimal" className="w-32" defaultValue={settings.monthlyBudget || ''} onBlur={(e) => void change({ monthlyBudget: Math.max(0, Number(e.target.value) || 0) })} />
        </Field>
      </Section>

      <Section title="Your profile" description="Added to every chat and document, so results fit you.">
        <Field label="About you" htmlFor="identity">
          <Textarea id="identity" rows={3} placeholder="I teach biology to teenagers" defaultValue={settings.identity} onBlur={(e) => void change({ identity: e.target.value.trim() })} />
        </Field>
        <Field label="Writing style" htmlFor="style" hint="Saved when you leave the field.">
          <Textarea id="style" rows={3} placeholder="Short sentences, no jargon, British spelling" defaultValue={settings.writingStyle} onBlur={(e) => void change({ writingStyle: e.target.value.trim() })} />
        </Field>
      </Section>

      <Section title="Appearance" description="Follows your system unless you choose.">
        <Field label="Theme" htmlFor="theme">
          <Select id="theme" className="block w-48" value={settings.theme ?? 'system'} onChange={(e) => void change({ theme: e.target.value as Values['theme'] })}>
            <option value="system">Same as system</option><option value="light">Light</option><option value="dark">Dark</option>
          </Select>
        </Field>
      </Section>

      <Section title="YouTube reader" description="yt-dlp, the tool that searches YouTube and reads captions. The app keeps it up to date, and gets the latest one when something fails.">
        <div className="flex items-center gap-3">
          <p className="flex-1">{version.error ?? (version.data ? `Version ${version.data}` : 'Checking version')}</p>
          <Button variant="outline" size="sm" disabled={updating} onClick={() => {
            setUpdating(true);
            void run(async () => {
              const before = version.data;
              const now = await backend.updateYtdlp();
              await version.reload();
              return now === before ? 'Already up to date' : `Updated to ${now}`;
            }, 'The update failed, so the current version stays').finally(() => setUpdating(false));
          }}>{updating && <Loader2 className="animate-spin" />}{updating ? 'Updating' : 'Check for update'}</Button>
        </div>
      </Section>

      <Section title="Send from YouTube" description="A bookmark for your browser. On YouTube, click it to open the video, playlist or channel here.">
        <Button variant="outline" onClick={() => void run(async () => { await backend.openBookmarkPage(); return false; }, 'The page could not be opened')}>Add it to my browser</Button>
      </Section>

      <Section title="Notes folder" description="Where documents and highlights go as Markdown files. Choose a folder in your Obsidian vault, or any other.">
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 break-words">{notes.data ?? 'None chosen yet'}</p>
          <Button variant="outline" size="sm" onClick={() => void run(async () => {
            if (!(await backend.chooseNotesDir())) return false;
            await notes.reload();
            return 'Notes folder changed';
          }, 'The folder was not changed')}>{notes.data ? 'Change folder' : 'Choose folder'}</Button>
        </div>
      </Section>

      <Section title="AI assistants" description="Give Claude, Cursor and others that speak MCP your video library. It needs no OpenRouter key and costs nothing here.">
        <Assistants onChange={(patch) => void change(patch)} />
      </Section>

      <Section title="Your data" description="Projects, documents, images and costs live only on this computer.">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void run(async () => (await backend.createBackup(`yt-deepsearch-backup-${new Date().toLocaleDateString('sv')}.zip`)) && 'Backup saved', 'The backup was not saved')}>Save a backup</Button>
          <Button variant="outline" onClick={() => { setBackup(null); setConfirm('restore'); }}>Restore from a file</Button>
        </div>
        <p className="text-xs text-muted-foreground">A backup is one file with everything except your OpenRouter key.</p>
        <AutomaticBackups onRestore={(name) => { setBackup(name); setConfirm('restore'); }} />
        <RecentlyDeleted />
      </Section>

      <Section title="Keyboard" description="Use Ctrl instead of Cmd on Windows and Linux.">
        <dl className="grid grid-cols-[8rem_1fr] gap-y-2">
          {[['Cmd K', 'Find anything'], ['Cmd N', 'New search'], ['Cmd 1 to Cmd 7', 'Switch section'], ['Cmd ,', 'Settings'], ['Enter', 'Send a question'], ['Shift Enter', 'New line in a question'], ['Space or K', 'Play or pause a video'], ['Left, Right', 'Back or forward 5 seconds'], ['N, P', 'Next or previous key moment'], ['H', 'Highlight the line being said'], ['/', 'Search the transcript']].map(([k, what]) => (
            <div key={k} className="contents"><dt className="font-medium">{k}</dt><dd className="text-muted-foreground">{what}</dd></div>
          ))}
        </dl>
      </Section>

      <Section title="About" description="YT DeepSearch is not affiliated with YouTube or Google.">
        <div className="flex items-center gap-3">
          <p className="flex-1">{app.data ? `Version ${app.data}` : ''}</p>
          <Button variant="outline" size="sm" onClick={() => void run(async () => { await backend.openLicenses(); return false; }, 'The licences could not be opened')}>Open source licences</Button>
        </div>
      </Section>

      <ConfirmDialog
        open={confirm === 'key'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Remove your OpenRouter key?"
        description="It is deleted from this computer. AI features stop until you add one."
        confirmLabel="Remove key"
        onConfirm={() => run(async () => { await backend.removeKey(); await refreshKey(); return 'Key removed'; }, 'The key was not removed')}
      />
      <ConfirmDialog
        open={confirm === 'restore'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Replace everything with a backup?"
        description="All projects, documents and costs now in the app are replaced by those in the backup. What you have now is kept first, among the automatic backups."
        confirmLabel={backup ? 'Restore' : 'Choose a file'}
        onConfirm={() => run(async () => {
          if (backup) await backend.restoreSaved(backup);
          else if (!(await backend.restoreBackup())) return false;
          ws.stopWork();
          ws.close();
          await Promise.all([reload(), reloadFollows()]);
          router.push('/');
          return 'Backup restored';
        }, 'Nothing was changed')}
      />
    </Page>
  );
}
