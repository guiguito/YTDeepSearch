import { toast } from 'sonner';
import { backend, errorMessage } from './backend';
import { OUTSIDE } from './useLoad';

/** Says what was deleted, with a way back. After that it is in Settings for 30 days. */
export function undoable(message: string, bringBack: () => Promise<unknown>, then?: () => unknown) {
  let used = false;
  toast(message, { duration: 10_000, action: { label: 'Undo', onClick: () => {
    if (used) return;
    used = true;
    bringBack().then(async () => {
      // Lists that are open show it again.
      window.dispatchEvent(new Event(OUTSIDE));
      await then?.();
    }).catch((e) => toast.error('It could not be brought back', { description: errorMessage(e) }));
  } } });
}

export const undoDelete = (message: string, deleted: string, then?: () => unknown) => undoable(message, () => backend.bringBack(deleted), then);
