'use client';

import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { External, Field } from './ui/misc';

export function KeyForm({ onSaved }: { onSaved?: () => void }) {
  const { refreshKey } = useApp();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await backend.setKey(value);
      setValue('');
      await refreshKey();
      onSaved?.();
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <form onSubmit={submit}>
      <Field
        label="OpenRouter API key"
        htmlFor="api-key"
        hint={<>Create one at <External href="https://openrouter.ai/keys" className="text-primary underline underline-offset-2">openrouter.ai/keys</External>. It is stored in your system’s keychain and only ever sent to OpenRouter.</>}
      >
        <div className="flex gap-2">
          <Input id="api-key" type="password" autoComplete="off" spellCheck={false} placeholder="sk-or-…" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} />
          <Button type="submit" disabled={busy || !value.trim()}>{busy && <Loader2 className="animate-spin" />}{busy ? 'Checking' : 'Save key'}</Button>
        </div>
      </Field>
      {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
    </form>
  );
}
