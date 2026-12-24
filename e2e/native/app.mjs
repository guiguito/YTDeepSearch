// Starts the real debug app and drives its real webview through the MCP bridge.
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch(binary, env) {
  const child = spawn(binary, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  let exited = false;
  child.on('exit', () => { exited = true; });
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`The app did not open its bridge:\n${output}`)), 30_000);
    const read = (d) => {
      output += d;
      // Printed by the bridge. Reading it, rather than assuming 9223, never drives another app by mistake.
      const m = output.match(/127\.0\.0\.1:(\d+)/);
      if (m) { clearTimeout(timer); resolve(Number(m[1])); }
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`The app exited with ${code}:\n${output}`)); });
  });
  // The port is printed a moment before anyone listens on it.
  const connect = async (tries = 20) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    try {
      await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });
      return ws;
    } catch (e) {
      if (!tries) throw e;
      await sleep(250);
      return connect(tries - 1);
    }
  };
  const ws = await connect();
  const waiting = new Map();
  let seq = 0;
  ws.on('message', (raw) => { const m = JSON.parse(raw); waiting.get(m.id)?.(m); waiting.delete(m.id); });
  const send = (command, args) => new Promise((resolve, reject) => {
    const id = String(++seq);
    const timer = setTimeout(() => reject(new Error(`No answer to ${command}`)), 15_000);
    waiting.set(id, (m) => { clearTimeout(timer); if (m.success === false) reject(new Error(m.error)); else resolve(m.data); });
    ws.send(JSON.stringify({ command, id, args }));
  });

  /** Runs `fn(...args)` in the page. Must be synchronous. */
  const run = (fn, ...args) => send('execute_js', { script: `return (${fn})(...${JSON.stringify(args)})` });
  const within = async (ms, what, fn, ...args) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) {
      const v = await run(fn, ...args).catch(() => null);
      if (v) return v;
    }
    throw new Error(`Timed out: ${what}\n--- page ---\n${await run(() => document.body.innerText).catch(() => '(no page)')}\n--- app ---\n${output.slice(-1500)}`);
  };
  const until = (what, fn, ...args) => within(15_000, what, fn, ...args);
  // The first start on a new computer is slow, most of all on Windows.
  await within(90_000, 'the first screen', () => !!document.body.innerText.trim());
  let heard = 0;
  return {
    run, until, send,
    /** Writes down the short messages from now on. They may be gone again before anyone looks. */
    async hear() {
      heard = 0;
      await run(() => {
        window.toasts = [];
        new MutationObserver((all) => {
          for (const n of all.flatMap((m) => [...m.addedNodes])) {
            const el = n.nodeType === 1 && (n.matches('[data-sonner-toast]') ? n : n.querySelector('[data-sonner-toast]'));
            if (el) window.toasts.push(el.textContent);
          }
        }).observe(document.body, { childList: true, subtree: true });
        return true;
      });
    },
    /** A short message, said since the last one asked for. */
    async told(text) {
      heard = await until(`message "${text}"`, (t, from) => window.toasts.findIndex((x, i) => i >= from && x.includes(t)) + 1, text, heard);
    },
    sees: (text) => until(`text "${text}"`, (t) => document.body.innerText.includes(t), text),
    click: (name, scope = 'body') => until(`button "${name}"`, (n, s) => {
      const label = (e) => (e.getAttribute('aria-label') ?? e.innerText).trim();
      const all = [...document.querySelectorAll(`${s} :is(button, a, [role=menuitem], [role=tab])`)].filter((e) => !e.disabled);
      const el = all.find((e) => label(e) === n) ?? all.find((e) => label(e).startsWith(n));
      if (!el) return false;
      // Radix menus open on pointerdown.
      if (el.getAttribute('aria-haspopup') === 'menu') el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' }));
      else el.click();
      return true;
    }, name, scope),
    /** Opens a menu and picks from it. Tried again when it closed at once. One left half-closed, as in a covered window, will do. */
    async pick(menu, item) {
      for (let tries = 5; ; tries--) {
        await this.click(menu);
        for (let i = 0; i < 15; i++) {
          const done = await run((n) => {
            const el = [...document.querySelectorAll('[role=menu] [role=menuitem]')].find((e) => e.innerText.trim().startsWith(n));
            el?.click();
            return !!el;
          }, item).catch(() => false);
          if (done) return;
          await sleep(100);
        }
        if (!tries) throw new Error(`No “${item}” in the menu “${menu}”`);
      }
    },
    fill: (selector, value) => until(`field ${selector}`, (s, v) => {
      const el = document.querySelector(s);
      if (!el || el.disabled) return false;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }, selector, value),
    submit: (selector) => run((s) => { document.querySelector(s).closest('form').requestSubmit(); return true; }, selector),
    close: async () => {
      ws.close();
      child.kill();
      for (let i = 0; i < 50 && !exited; i++) await sleep(50);
      if (!exited) child.kill('SIGKILL');
    },
  };
}
