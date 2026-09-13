'use client';

import { getFirebaseAuth } from '@/lib/firebase/config';

/**
 * fetch() for our own API routes, with the caller's Firebase ID token attached.
 *
 * getIdToken() serves a cached token with no network I/O until shortly before
 * expiry, so even per-keystroke callers pay only a microtask.
 *
 * Returns the raw Response — the streaming callers need the body reader.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const user = getFirebaseAuth().currentUser;
  const token = user ? await user.getIdToken() : null;

  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  return fetch(path, { ...init, headers });
}

/** Reads {error:{message}} off a failed Response, falling back to a default. */
export async function apiErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json();
    return body?.error?.message || body?.error || fallback;
  } catch {
    return fallback;
  }
}
