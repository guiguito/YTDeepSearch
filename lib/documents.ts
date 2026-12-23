import { toast } from 'sonner';
import type { Content } from '@/types';
import { backend } from './backend';

/** A project's document opens beside its videos and chat. */
export const docHref = (d: Pick<Content, 'id' | 'projectId' | 'typeId'>) =>
  d.typeId === 'library-answer' ? `/ask?doc=${d.id}` : d.projectId ? `/workspace?project=${d.projectId}&tab=documents&doc=${d.id}` : `/documents?doc=${d.id}`;

/** Opens a finished document if the user is still waiting for it. Otherwise says it is there. */
export function deliver(title: string, doc: Content, open: () => void, waiting: boolean) {
  // Nobody at the window means nobody to read it, so it stays until they are back.
  const said = waiting ? open() : toast.success(title, { description: doc.title, duration: document.hasFocus() ? 12_000 : Infinity, action: { label: 'Open', onClick: open } });
  backend.notify(title, doc.title, () => { if (said) toast.dismiss(said); open(); });
}
