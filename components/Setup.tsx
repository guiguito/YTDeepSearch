'use client';

import { Check } from 'lucide-react';
import { useApp } from '@/lib/app';
import { ExampleButton } from './ExampleButton';
import { KeyForm } from './KeyForm';
import { ModelPicker } from './ModelPicker';
import { Button } from './ui/button';
import { Logo } from './ui/misc';

export function Setup() {
  const { key, save } = useApp();
  return (
    <main className="flex h-full overflow-y-auto">
      <div className="m-auto w-full max-w-lg px-6 py-10">
        <Logo className="-ml-2 size-28" />
        <h1 className="mt-2 text-3xl">Learn from YouTube, in depth</h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Search a topic, let AI pick the best videos, then question them and write from what they say. Your projects stay on this computer. There is no account.
        </p>
        <div className="mt-6 flex items-center gap-4 rounded-xl border bg-surface p-4">
          <p className="min-w-0 flex-1"><span className="block font-medium">See what it does first</span><span className="text-muted-foreground">A finished project from three NASA videos. No key needed.</span></p>
          <ExampleButton onOpen={() => save({ setupDone: true })} />
        </div>
        <div className="mt-8 space-y-6">
          {key.present ? <p className="flex items-center gap-2 font-medium"><Check className="size-4 text-good" aria-hidden />OpenRouter key saved</p> : <KeyForm />}
          <ModelPicker kind="text" label="Model for reading and writing" />
          <ModelPicker kind="image" label="Model for illustrations" />
        </div>
        <div className="mt-8 flex items-center gap-3">
          <Button size="lg" disabled={!key.present} onClick={() => void save({ setupDone: true })}>Start searching</Button>
          {!key.present && <Button size="lg" variant="ghost" onClick={() => void save({ setupDone: true })}>Continue without AI</Button>}
        </div>
      </div>
    </main>
  );
}
