'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent } from 'react';
import { toast } from 'sonner';
import { backend } from '@/lib/backend';
import { useOpenTopic } from '@/lib/useOpenTopic';

/** Opens what the bookmark in the user's browser sends. */
export function OpenLinks() {
  const router = useRouter();
  const { go, adding, error } = useOpenTopic();
  const open = useEffectEvent(async () => {
    const link = await backend.takeLink().catch(() => null);
    if (link === null) return;
    if (!link) return void toast.info('Open a video, playlist or channel on YouTube first, then click the bookmark.');
    const id = new URL(link).searchParams.get('v');
    // Sent before: back to where it is, rather than a second project with the same video.
    const known = id && (await backend.projects().catch(() => [])).find((p) => p.videos.some((v) => v.id === id));
    if (known) router.push(`/workspace?project=${known.id}&tab=sources`);
    else go(link);
  });
  useEffect(() => {
    // One may be waiting: it can be what started the app.
    void open();
    return backend.onLink(() => void open());
  }, []);
  useEffect(() => {
    if (!adding) return;
    toast.loading('Opening it from YouTube', { id: 'link', duration: Infinity });
    return () => void toast.dismiss('link');
  }, [adding]);
  useEffect(() => { if (error) toast.error('It could not be opened', { description: error }); }, [error]);
  return null;
}
