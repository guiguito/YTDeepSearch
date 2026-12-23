import { useSyncExternalStore } from 'react';
import type { Watched } from '@/types';
import { backend } from './backend';

// How far each video was watched. Every thumbnail in the app shows it, so it lives outside React.
let all: Record<string, Watched | undefined> = {};
const listeners = new Set<() => void>();
const change = (next: typeof all) => { all = next; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const loadWatched = async () => change(await backend.watched());
export const useWatched = (videoId: string) => useSyncExternalStore(subscribe, () => all[videoId], () => undefined);
export const watchedOf = (videoId: string) => all[videoId];

/** Shown at once, saved behind the scenes. A place that could not be saved is not worth interrupting a video for. */
export function saveWatched(videoId: string, at: number, length: number) {
  change({ ...all, [videoId]: { at, length } });
  backend.setWatched(videoId, at, length).catch(() => {});
}

/** The first seconds are not worth coming back to, and the credits count as the end. */
export const started = (w?: Watched) => !!w && w.at >= 10;
export const finished = (w?: Watched) => !!w && w.at >= w.length * 0.95;
/** Where to go on, in seconds. 0 for a video that is new or was finished. */
export const resumeAt = (w?: Watched) => (w && started(w) && !finished(w) ? Math.floor(w.at) : 0);
