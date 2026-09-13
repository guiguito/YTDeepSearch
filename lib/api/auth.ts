import { NextRequest } from 'next/server';
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase/admin';
import { ModelId } from '@/lib/context/AppContext';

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

const FLASH: ModelId = 'gemini-3-flash-preview';

/**
 * Mirrors the test getModel() uses to route a request to Pro
 * (lib/ai/config.ts), so authorisation and routing cannot disagree.
 */
export const isProModel = (modelId?: string): boolean => !!modelId && modelId.includes('pro');

/**
 * The model this user is actually allowed to use.
 *
 * Pro costs materially more per call, so it is limited to profiles carrying
 * `isAdmin: true`. Hiding the dropdown enforces nothing on its own — both stream
 * routes take `modelId` from the request body, so this is the only place the
 * limit is real.
 *
 * A non-admin asking for Pro is quietly served Flash rather than rejected: they
 * did not choose the model, and a 403 would turn a stale client-side selection
 * into a broken generation.
 *
 * Costs nothing on the default path — a non-Pro request never reads Firestore.
 */
export async function resolveModelId(uid: string, requested?: ModelId): Promise<ModelId | undefined> {
  if (!isProModel(requested)) return requested;

  try {
    // Admin SDK: bypasses firestore.rules, so this is unaffected by how the
    // client-side write lock on isAdmin is expressed.
    const snap = await getAdminFirestore().collection('users').doc(uid).get();
    if (snap.data()?.isAdmin === true) return requested;
  } catch (error) {
    console.error('isAdmin lookup failed; falling back to Flash', error);
    return FLASH;
  }

  console.warn(`Model downgraded to Flash: user ${uid} requested ${requested} without isAdmin`);
  return FLASH;
}
