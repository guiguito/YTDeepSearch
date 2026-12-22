'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { backend, errorMessage } from '@/lib/backend';
import { Button } from './ui/button';

/** Opens a finished project, so someone without a key can see what the app does. */
export function ExampleButton({ onOpen, className }: { onOpen?: () => Promise<void>; className?: string }) {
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
  return <Button variant="secondary" className={className} disabled={busy} onClick={() => void open()}>Open the example</Button>;
}
