'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Copy, FilePlus2, SendHorizontal, Square } from 'lucide-react';
import { toast } from 'sonner';
import type { Message } from '@/types';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { docHref, seen } from '@/lib/documents';
import { withSources } from '@/lib/export';
import { usd } from '@/lib/format';
import { shortModel } from '@/lib/models';
import { useWorkspace } from '@/lib/workspace';
import { toSources } from '@/lib/citations';
import { Checked } from '../Checked';
import { Cited } from '../Cited';
import { VideoDialog, type Moment } from '../VideoDialog';
import { Button } from '../ui/button';
import { ConfirmDialog } from '../ui/confirm-dialog';
import { Notice } from '../ui/misc';

export function Chat({ onSaved }: { onSaved: () => Promise<void> }) {
  const router = useRouter();
  const ws = useWorkspace();
  const { key } = useApp();
  const [text, setText] = useState('');
  const [moment, setMoment] = useState<Moment | null>(null);
  const [clearing, setClearing] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const busy = ws.answer !== null;
  const reading = ws.selected.some((v) => (ws.transcripts[v.id]?.status ?? 'loading') === 'loading');
  const { loadQuestions, messages } = ws;

  useEffect(() => { void loadQuestions(); }, [loadQuestions, ws.projectId]);
  useEffect(() => seen(`chat:${ws.projectId}`), [ws.projectId]);
  // Braces matter: newer browsers return a promise here, which React would take for a cleanup function.
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages.length, busy]);

  const ask = (question: string) => {
    const q = question.trim();
    if (!q || busy || reading || !key.present) return;
    setText('');
    void ws.ask(q);
  };
  const keep = async (m: Message, question = 'Answer') => {
    try {
      const doc = await backend.createContent({ projectId: m.projectId, typeId: 'answer', title: question.replace(/\s+/g, ' ').slice(0, 200), topic: ws.topic, content: m.content, sources: m.sources });
      await onSaved();
      toast.success('Saved in Documents', { action: { label: 'Open', onClick: () => router.push(docHref(doc)) } });
    } catch (e) {
      toast.error('The answer was not saved', { description: errorMessage(e) });
    }
  };
  return (
    <div className="mx-auto flex min-h-[calc(100vh-8.75rem)] max-w-3xl flex-col">
      <div className="flex-1 space-y-8 pb-8" aria-live="polite">
        {!messages.length && !busy && (
          <div className="pt-6">
            <h2 className="text-lg">Ask anything about your videos</h2>
            <p className="mt-1 text-muted-foreground">Answers point to the moment in the video they come from.</p>
            {ws.questions.length > 0 && (
              <ul className="mt-5 divide-y border-y">
                {ws.questions.map((q) => (
                  <li key={q.question}><button type="button" disabled={reading} onClick={() => ask(q.question)} className="w-full py-3 text-left text-base hover:text-primary disabled:opacity-60">{q.question}</button></li>
                ))}
              </ul>
            )}
          </div>
        )}
        {messages.map((m, i) => m.role === 'user' ? <Question key={m.id}>{m.content}</Question> : (
          <div key={m.id}>
            <Checked markdown={m.content} sources={m.sources} projectId={m.projectId} onOpen={setMoment} />
            <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span>{m.model && shortModel(m.model)}{m.cost !== null && `, ${usd(m.cost)}`}</span>
              <Button size="icon" variant="ghost" className="size-7" aria-label="Copy answer" onClick={() => void navigator.clipboard.writeText(withSources(m)).then(() => toast.success('Copied'), () => toast.error('Copying was refused'))}><Copy /></Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void keep(m, messages[i - 1]?.content)}><FilePlus2 />Save as document</Button>
            </p>
          </div>
        ))}
        {busy && (
          <>
            <Question>{ws.asked}</Question>
            {ws.answer ? <Cited markdown={ws.answer} sources={toSources(ws.selected)} onOpen={setMoment} /> : <p role="status" className="animate-pulse text-muted-foreground">Reading the transcripts</p>}
          </>
        )}
        {ws.chatError && <Notice tone="error" action={<Button size="sm" variant="outline" onClick={() => ask(ws.chatError!.question)}>Try again</Button>}>{ws.chatError.message}</Notice>}
        <div ref={end} />
      </div>
      <form className="sticky bottom-0 bg-background pt-2 pb-4" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(text); }}>
        <div className="flex items-end gap-2 rounded-xl border border-input bg-background p-2 focus-within:border-ring">
          <textarea
            aria-label="Your question"
            rows={1}
            autoFocus
            placeholder={key.present ? 'Ask a question' : 'Add an OpenRouter key in Settings to ask questions'}
            disabled={!key.present}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // isComposing: Enter also confirms an accent or a Japanese word.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text); }
            }}
            className="field-sizing-content max-h-48 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 outline-none"
          />
          {busy
            ? <Button type="button" size="icon" variant="secondary" aria-label="Stop answering" onClick={ws.stopAnswer}><Square /></Button>
            : <Button type="submit" size="icon" aria-label="Ask" disabled={!text.trim() || reading || !key.present}><SendHorizontal /></Button>}
        </div>
        <div className="mt-1.5 flex justify-between px-2 text-xs text-muted-foreground">
          <span>{reading ? 'Waiting for the captions' : 'Enter to send, Shift+Enter for a new line'}</span>
          {messages.length > 0 && !busy && <button type="button" className="hover:text-foreground" onClick={() => setClearing(true)}>Clear chat</button>}
        </div>
      </form>
      <VideoDialog moment={moment} onClose={() => setMoment(null)} />
      <ConfirmDialog open={clearing} onOpenChange={setClearing} title="Clear this chat?" description="All questions and answers in this project are deleted." confirmLabel="Clear" onConfirm={ws.clearChat} />
    </div>
  );
}

const Question = ({ children }: { children: string }) => (
  <p className="ml-auto w-fit max-w-[85%] rounded-xl bg-secondary px-4 py-2.5 whitespace-pre-wrap">{children}</p>
);
