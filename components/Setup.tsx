'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/lib/app';
import { modelName, shortModel } from '@/lib/models';
import { useOpenTopic } from '@/lib/useOpenTopic';
import { cn } from '@/lib/utils';
import { AiSource } from './AiSource';
import { ExampleButton } from './ExampleButton';
import { KeyForm } from './KeyForm';
import { ModelPicker } from './ModelPicker';
import { SearchBox } from './SearchBox';
import { SetupArt } from './SetupArt';
import { Button } from './ui/button';
import { Logo, Notice } from './ui/misc';

type Step = 'welcome' | 'key' | 'topic';
const IDEAS = ['How sourdough works', 'Heat pumps in old houses', 'Sleep better'];

/** The first launch: what the app is for, a key, and straight into a first search. */
export function Setup() {
  const { ai, key, tool, save, textModel, imageModel, textModelId, imageModelId } = useApp();
  // A key can be there already, from an earlier install. Decided once, so the steps do not change underway.
  const [steps] = useState<Step[]>(ai ? ['welcome', 'topic'] : ['welcome', 'key', 'topic']);
  const [at, setAt] = useState(0);
  const [models, setModels] = useState(false);
  const step = steps[at];
  const done = () => save({ setupDone: true });
  const { go, adding, error } = useOpenTopic(() => void done());
  const heading = useRef<HTMLHeadingElement>(null);
  const topic = useRef<HTMLInputElement>(null);
  useEffect(() => { if (at) (topic.current ?? heading.current)?.focus(); }, [at]);
  const next = () => setAt((i) => i + 1);

  return (
    <main className="grid h-full grid-cols-[minmax(26rem,1fr)_1.15fr]">
      <div className="flex min-h-0 flex-col overflow-y-auto px-12 pt-10 pb-8">
        <Logo className="-ml-1 size-16 shrink-0" />
        <div key={step} className="my-auto max-w-md animate-in py-8 duration-300 fade-in">
          <h1 ref={heading} tabIndex={-1} className="text-4xl leading-[1.1] font-bold outline-none">
            {step === 'welcome' ? 'The answer is somewhere in 30 videos' : step === 'key' ? 'Connect your AI' : 'What do you want to learn first?'}
          </h1>
          {step === 'welcome' && (
            <>
              <p className="mt-4 text-lg leading-relaxed text-muted-foreground">YT DeepSearch finds them, reads them, and takes you to the second it was said.</p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" onClick={next}>Get started</Button>
                <ExampleButton size="lg" variant="ghost" label="Look around an example" onOpen={done} />
              </div>
            </>
          )}
          {step === 'key' && (
            <>
              <p className="mt-4 mb-6 text-base leading-relaxed text-muted-foreground">With your own OpenRouter key, you pay for what you use and see every cent. Or use a plan you already have.</p>
              <AiSource><KeyForm onSaved={next} /></AiSource>
            </>
          )}
          {step === 'topic' && (
            <>
              <p className="mt-4 mb-6 text-base leading-relaxed text-muted-foreground">
                {ai ? 'AI picks the best videos. Then ask them anything.' : 'Without AI you can search, watch and read transcripts. Set it up any time in Settings.'}
              </p>
              <SearchBox large label="Topic or YouTube link" placeholder="A topic or a link" action={adding ? 'Opening' : 'Search'} disabled={adding} onSearch={go} inputRef={topic} />
              {error && <Notice tone="error" className="mt-3">{error}</Notice>}
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {IDEAS.map((t) => <li key={t}><Button size="sm" variant="secondary" disabled={adding} onClick={() => go(t)}>{t}</Button></li>)}
              </ul>
              {!tool && key.present && (models ? (
                <div className="mt-8 space-y-4">
                  <ModelPicker kind="text" label="Model for reading and writing" />
                  <ModelPicker kind="image" label="Model for illustrations" />
                </div>
              ) : (
                <p className="mt-8 text-muted-foreground">
                  Reads and writes with {textModel ? modelName(textModel) : shortModel(textModelId)}, draws with {imageModel ? modelName(imageModel) : shortModel(imageModelId)}.{' '}
                  <button type="button" className="font-medium text-primary underline underline-offset-2" onClick={() => setModels(true)}>Change models</button>
                </p>
              ))}
            </>
          )}
        </div>
        <footer className="flex min-h-9 items-center gap-4">
          <ol className="flex w-28 gap-1.5" aria-label="Setup">
            {steps.map((s, i) => <li key={s} aria-current={i === at ? 'step' : undefined} className={cn('h-1 flex-1 rounded-full transition-colors', i <= at ? 'bg-primary' : 'bg-border')}><span className="sr-only">Step {i + 1} of {steps.length}</span></li>)}
          </ol>
          <span className="flex-1" />
          {at > 0 && <Button variant="ghost" onClick={() => setAt((i) => i - 1)}>Back</Button>}
          {step === 'key' && <Button variant="ghost" onClick={next}>{ai ? 'Next' : 'Skip for now'}</Button>}
          {step === 'topic' && <Button variant="ghost" onClick={() => void done()}>Go to the home screen</Button>}
        </footer>
      </div>
      {/* Its prices are those of OpenRouter. */}
      <SetupArt key={step} step={step === 'key' && tool ? 'topic' : step} />
    </main>
  );
}
