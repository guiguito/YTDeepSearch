import { NextRequest } from 'next/server';
import { getAdminAuth } from '@/lib/firebase/admin';

export type AuthResult = { uid: string } | { error: Response };

const deny = (message: string, status: number) =>
  new Response(JSON.stringify({ success: false, error: { message, code: 'UNAUTHENTICATED' } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * Verifies the Firebase ID token on `Authorization: Bearer <token>`.
 *
 * Call this as the FIRST statement in a handler, before request.json() and
 * before any ReadableStream is constructed — the streaming clients parse
 * newline-delimited JSON and would choke on an error body arriving mid-stream.
 *
 * verifyIdToken only needs the project id and Google's public certs, so this
 * works in local dev without a service account. Deliberately not passing
 * checkRevoked, which does require credentials.
 */
export async function requireUser(request: NextRequest): Promise<AuthResult> {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token) return { error: deny('Sign in required', 401) };

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    return { uid: decoded.uid };
  } catch {
    return { error: deny('Session expired — sign in again', 401) };
  }
}

export const isDenied = (result: AuthResult): result is { error: Response } => 'error' in result;

