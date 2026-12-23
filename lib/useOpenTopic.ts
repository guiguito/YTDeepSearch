import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { isListLink, isVideoLink } from '@/components/SearchBox';
import { backend, errorMessage } from './backend';
import { useWorkspace } from './workspace';

/** Opens a topic, video, playlist or channel as a new project. `onOpen` runs once there is something to show. */
export function useOpenTopic(onOpen?: () => void) {
  const router = useRouter();
  const ws = useWorkspace();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async (text: string) => {
    setError(null);
    const list = isListLink(text);
    if (!list && !isVideoLink(text)) ws.start(text);
    else {
      setAdding(true);
      try {
        if (list) {
          ws.close();
          await ws.addList(text);
        } else {
          const video = await backend.video(text);
          ws.close();
          ws.add(video);
        }
      } catch (e) {
        return setError(errorMessage(e));
      } finally {
        setAdding(false);
      }
    }
    router.push('/workspace');
    onOpen?.();
  };
  return { go: (text: string) => void go(text), adding, error };
}
