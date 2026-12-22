'use client';

import { useRouter } from 'next/navigation';
import { useState, type ComponentProps } from 'react';
import { toast } from 'sonner';
import { backend, errorMessage } from '@/lib/backend';
import { Button } from './ui/button';

/** Opens a finished project, so someone without a key can see what the app does. */
export function ExampleButton({ onOpen, label = 'Open the example', ...props }: { onOpen?: () => Promise<void>; label?: string } & Pick<ComponentProps<typeof Button>, 'variant' | 'size'>) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    try {
      const id = await backend.addExample();
      router.push(`/workspace?project=${id}&tab=chat`);
      await onOpen?.();
    } catch (e) {
      toast.error('The example could not be opened', { description: errorMessage(e) });
      setBusy(false);
    }
  };
  return <Button variant="secondary" {...props} disabled={busy} onClick={() => void open()}>{label}</Button>;
}
