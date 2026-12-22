// The real app, driven from a script: `backend` calls made here run in its Rust core.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch, sleep } from '../e2e/native/app.mjs';

const ROOT = resolve(import.meta.dirname, '..');

/** From the environment, or a .env file that is never committed. */
function apiKey(): string {
  const file = join(ROOT, '.env');
  const key = process.env.OPENROUTER_API_KEY ?? (existsSync(file) ? /sk-or-[\w-]+/.exec(readFileSync(file, 'utf8'))?.[0] : undefined);
  if (!key) throw new Error('Set OPENROUTER_API_KEY, or put it in .env');
  return key;
}

export type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

export async function openApp(data: string): Promise<{ invoke: Invoke; close: () => Promise<void> }> {
  const app = await launch(join(ROOT, 'src-tauri/target/debug/yt-deepsearch'), { YDS_DATA_DIR: data, YDS_OPENROUTER_KEY: apiKey() });
  await app.until('the page', () => '__TAURI_INTERNALS__' in window && document.body.innerText.length > 0);
  let seq = 0;
  const invoke: Invoke = async (command, args = {}) => {
    const id = ++seq;
    // The bridge only runs short scripts, so the call is started in the page and its answer collected later.
    await app.run((n: number, c: string, json: string) => {
      const w = window as unknown as { answers?: Record<number, unknown>; __TAURI_INTERNALS__: { invoke: (c: string, a: object) => Promise<unknown>; transformCallback: (f: () => void) => number } };
      const answers = (w.answers ??= {});
      const a = JSON.parse(json, (_, v) => (v === '__CHANNEL__' ? `__CHANNEL__:${w.__TAURI_INTERNALS__.transformCallback(() => {})}` : v));
      w.__TAURI_INTERNALS__.invoke(c, a).then((ok) => { answers[n] = { ok: ok ?? null }; }, (error) => { answers[n] = { error }; });
      return true;
    }, id, command, JSON.stringify(args, (_, v) => (typeof v === 'string' && v.startsWith('__CHANNEL__:') ? '__CHANNEL__' : v)));
    for (;;) {
      const r = await app.run((n: number) => {
        const answers = (window as unknown as { answers: Record<number, unknown> }).answers;
        const got = answers[n] ?? null;
        delete answers[n];
        return got;
      }, id) as { ok?: unknown; error?: unknown } | null;
      if (r && 'error' in r) throw r.error;
      if (r) return r.ok;
      await sleep(150);
    }
  };
  return { invoke, close: app.close };
}

/** Sends every `backend` call to this app from now on. */
export function connect(app: { invoke: Invoke }) {
  Object.assign(globalThis, { window: { __TAURI_INTERNALS__: { invoke: app.invoke, transformCallback: () => 0, unregisterCallback: () => {} } } });
}

/** At most `n` at a time, in order. */
export async function pool<T, R>(items: T[], n: number, work: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) { const i = next++; out[i] = await work(items[i], i); }
  }));
  return out;
}
